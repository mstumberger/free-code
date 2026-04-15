/**
 * WebView Server
 *
 * Embedded HTTP + WebSocket server using Bun.serve().
 * Provides a web UI for monitoring and controlling the CLI in real-time.
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { getFreeCodeConfig, getSystemPromptConfig, saveFreeCodeConfig } from '../../utils/freeCodeConfig.js'
import { FRONTEND_HTML } from './frontend.js'
import { startCloudflareTunnel } from './tunnel.js'

// ── Types ──────────────────────────────────────────────────────────────────

interface WSClient {
  ws: import('ws').WebSocket | any // Bun WebSocket
}

interface BroadcastEvent {
  type: string
  data?: unknown
}

type InjectMessageFn = (text: string) => void
type AbortQueryFn = () => void
type StateProvider = () => {
  messages: unknown[]
  model: string
  provider: string
  status: string
  tokenUsage?: { input: number; output: number; cost?: number }
}

// ── Action providers (registered from REPL.tsx) ───────────────────────────

type CommandInfo = { name: string; description: string; argumentHint?: string }
type ModelInfo = { id: string; name: string; description?: string }
type ProviderInfo = { current: string; providers: string[] }
type ConfigSafe = Record<string, unknown>

let commandListFn: (() => CommandInfo[]) | null = null
let modelListFn: (() => ModelInfo[]) | null = null
let providerInfoFn: (() => ProviderInfo) | null = null
let setModelFn: ((model: string) => void) | null = null
let setProviderFn: ((provider: string) => void) | null = null
let configGetFn: (() => ConfigSafe) | null = null
let configSetFn: ((updates: Record<string, unknown>) => void) | null = null
let skillListFn: (() => Array<{ name: string; description: string }>) | null = null

export function setCommandListProvider(fn: () => CommandInfo[]): void { commandListFn = fn }
export function setModelListProvider(fn: () => ModelInfo[]): void { modelListFn = fn }
export function setProviderInfoProvider(fn: () => ProviderInfo): void { providerInfoFn = fn }
export function setSetModelHandler(fn: (model: string) => void): void { setModelFn = fn }
export function setSetProviderHandler(fn: (provider: string) => void): void { setProviderFn = fn }
export function setConfigGetProvider(fn: () => ConfigSafe): void { configGetFn = fn }
export function setConfigSetHandler(fn: (updates: Record<string, unknown>) => void): void { configSetFn = fn }
export function setSkillListProvider(fn: () => Array<{ name: string; description: string }>): void { skillListFn = fn }

// ── State ──────────────────────────────────────────────────────────────────

const clients = new Set<WSClient>()
let server: ReturnType<typeof Bun.serve> | null = null
let injectMessageFn: InjectMessageFn | null = null
let abortQueryFn: AbortQueryFn | null = null
let stateProvider: StateProvider | null = null
let tunnelUrl: string | null = null

// ── Public API ─────────────────────────────────────────────────────────────

export function setInjectMessageCallback(fn: InjectMessageFn): void {
  injectMessageFn = fn
}

export function setAbortQueryCallback(fn: AbortQueryFn): void {
  abortQueryFn = fn
}

export function setStateProvider(provider: StateProvider): void {
  stateProvider = provider
}

export function broadcast(event: BroadcastEvent): void {
  const data = JSON.stringify(event)
  for (const client of clients) {
    try {
      client.ws.send(data)
    } catch {
      clients.delete(client)
    }
  }
}

export function getServerUrl(): string | null {
  if (!server) return null
  return `http://localhost:${server.port}`
}

export function getTunnelUrl(): string | null {
  return tunnelUrl
}

export async function startWebViewServer(config?: {
  port?: number
  tunnel?: boolean
}): Promise<{ localUrl: string; tunnelUrl?: string } | null> {
  const cfg = getFreeCodeConfig().webviewConfig

  let port = config?.port ?? (cfg?.port || 4567)

  // Guard: Chrome/Chromium blocks certain "unsafe" ports. Fall back to 4567.
  const UNSAFE_PORTS = new Set([1,7,9,11,13,15,17,19,20,21,22,23,25,37,42,43,53,77,79,87,95,101,102,103,104,109,110,111,113,115,117,119,123,135,139,143,179,389,427,465,512,513,514,515,526,530,531,532,540,548,554,556,563,587,601,636,993,995,1719,1720,1723,2049,3659,4045,5060,5061,6000,6566,6665,6666,6667,6668,6669,6697,10080])
  if (UNSAFE_PORTS.has(port)) {
    console.error(`[WebView] Port ${port} is blocked by browsers. Using 4567 instead.`)
    port = 4567
  }
  const useTunnel = config?.tunnel ?? cfg?.tunnel ?? false

  try {
    server = Bun.serve({
      port,
      fetch(req, server) {
        const url = new URL(req.url)

        // WebSocket upgrade
        if (url.pathname === '/ws') {
          const upgraded = server.upgrade(req)
          if (upgraded) return undefined as any
          return new Response('WebSocket upgrade failed', { status: 500 })
        }

        // REST API
        return handleRequest(req, url)
      },
      websocket: {
        open(ws) {
          clients.add({ ws })
          // Send initial state on connect
          if (stateProvider) {
            const state = stateProvider()
            ws.send(JSON.stringify({ type: 'init', data: state }))
          }
        },
        message(ws, message) {
          handleWSMessage(ws, message)
        },
        close(ws) {
          clients.delete({ ws } as WSClient)
        },
      },
    })
  } catch (err) {
    console.error(`[WebView] Failed to start server: ${err}`)
    return null
  }

  const localUrl = `http://localhost:${server.port}`
  console.error(`[WebView] Server running at ${localUrl}`)

  // Optional Cloudflare tunnel
  if (useTunnel) {
    tunnelUrl = await startCloudflareTunnel(server.port)
    if (tunnelUrl) {
      console.error(`[WebView] Tunnel: ${tunnelUrl}`)
      // Persist tunnel URL
      saveFreeCodeConfig((c) => ({
        ...c,
        webviewConfig: { ...c.webviewConfig, tunnelUrl },
      }))
    }
  }

  return { localUrl, tunnelUrl: tunnelUrl ?? undefined }
}

export function stopWebViewServer(): void {
  if (server) {
    server.stop()
    server = null
    console.error('[WebView] Server stopped')
  }
}

// ── HTTP Request Handler ───────────────────────────────────────────────────

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function handleRequest(req: Request, url: URL): Response {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  try {
    // Route: prefix-based matching
    const path = url.pathname

    if (path === '/') return serveFrontend()
    if (path === '/api/state') return jsonResponse(getStateSnapshot())
    if (path === '/api/commands') return jsonResponse(getCommands())
    if (path === '/api/models') return jsonResponse(getModels())
    if (path === '/api/providers') return jsonResponse(getProviders())
    if (path === '/api/skills') return jsonResponse(getSkills())
    if (path === '/api/config' && req.method === 'GET') return jsonResponse(getConfig())
    if (path === '/api/config' && req.method === 'POST') return handleConfigUpdate(req)
    if (path === '/api/model' && req.method === 'POST') return handleSetModel(req)
    if (path === '/api/provider' && req.method === 'POST') return handleSetProvider(req)
    if (path === '/api/system-prompt' && req.method === 'GET') return jsonResponse(getSystemPromptInfo())
    if (path === '/api/system-prompt' && req.method === 'POST') return handleUpdateSystemPrompt(req)
    if (path === '/api/prompts' && req.method === 'GET') return jsonResponse(getPromptsList())
    if (path.startsWith('/api/prompts/') && req.method === 'GET') return handleGetPrompt(path)
    if (path.startsWith('/api/prompts/') && req.method === 'POST') return handleSavePrompt(path, req)
    if (path === '/api/message' && req.method === 'POST') return handleSendMessage(req)
    if (path === '/api/image' && req.method === 'POST') return handleImageUpload(req)
    if (path === '/api/abort' && req.method === 'POST') return handleAbortQuery()

    return new Response('Not found', { status: 404, headers: CORS_HEADERS })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    })
  }
}

// ── Route handlers ────────────────────────────────────────────────────────

function serveFrontend(): Response {
  return new Response(FRONTEND_HTML, {
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

function getCommands(): CommandInfo[] {
  return commandListFn?.() ?? []
}

function getModels(): ModelInfo[] {
  return modelListFn?.() ?? []
}

function getProviders(): ProviderInfo {
  return providerInfoFn?.() ?? { current: 'unknown', providers: [] }
}

function getSkills(): Array<{ name: string; description: string }> {
  return skillListFn?.() ?? []
}

function getConfig(): ConfigSafe {
  return configGetFn?.() ?? {}
}

async function handleSetModel(req: Request): Promise<Response> {
  const body = (await req.json()) as { model?: string }
  if (!body.model) return jsonError('model is required', 400)
  if (!setModelFn) return jsonError('Model handler not available', 503)
  setModelFn(body.model)
  broadcast({ type: 'state', data: { model: body.model } })
  return jsonResponse({ ok: true })
}

async function handleSetProvider(req: Request): Promise<Response> {
  const body = (await req.json()) as { provider?: string }
  if (!body.provider) return jsonError('provider is required', 400)
  if (!setProviderFn) return jsonError('Provider handler not available', 503)
  setProviderFn(body.provider)
  broadcast({ type: 'state', data: { provider: body.provider } })
  return jsonResponse({ ok: true })
}

async function handleConfigUpdate(req: Request): Promise<Response> {
  const body = (await req.json()) as Record<string, unknown>
  if (!configSetFn) return jsonError('Config handler not available', 503)
  configSetFn(body)
  return jsonResponse({ ok: true })
}

async function handleSendMessage(req: Request): Promise<Response> {
  const body = (await req.json()) as { text?: string }
  if (!body.text) return jsonError('text is required', 400)
  if (!injectMessageFn) return jsonError('Message injection not available', 503)
  injectMessageFn(body.text)
  return jsonResponse({ ok: true })
}

async function handleImageUpload(req: Request): Promise<Response> {
  const body = (await req.json()) as { data?: string; filename?: string }
  if (!body.data) return jsonError('data (base64) is required', 400)
  if (!injectMessageFn) return jsonError('Message injection not available', 503)

  // Decode base64 and save to temp file
  const buffer = Buffer.from(body.data, 'base64')
  const filename = body.filename || `image_${Date.now()}.png`
  const tmpPath = join(tmpdir(), `webview_${filename}`)
  writeFileSync(tmpPath, buffer)

  // Inject a message telling the CLI about the image
  injectMessageFn(`Analyze this image: ${tmpPath}`)
  return jsonResponse({ ok: true, path: tmpPath })
}

function handleAbortQuery(): Response {
  if (abortQueryFn) {
    abortQueryFn()
    return jsonResponse({ ok: true })
  }
  return jsonError('Abort function not available', 503)
}

// ── WebSocket Message Handler ──────────────────────────────────────────────

function handleWSMessage(ws: any, message: string | Buffer): void {
  try {
    const event = JSON.parse(String(message))

    switch (event.type) {
      case 'send_message':
        if (injectMessageFn && event.text) {
          injectMessageFn(event.text)
          ws.send(JSON.stringify({ type: 'message_sent', text: event.text }))
        } else {
          ws.send(JSON.stringify({ type: 'error', error: 'Message injection not available' }))
        }
        break

      case 'execute_command':
        if (injectMessageFn && event.command) {
          const fullCmd = event.args ? `/${event.command} ${event.args}` : `/${event.command}`
          injectMessageFn(fullCmd)
          ws.send(JSON.stringify({ type: 'command_sent', command: event.command }))
        } else {
          ws.send(JSON.stringify({ type: 'error', error: 'Command injection not available' }))
        }
        break

      case 'update_system_prompt':
        if (event.content !== undefined) {
          const config = getSystemPromptConfig()
          writeFileSync(config.filePath, event.content, 'utf-8')
          if (event.mode) {
            saveFreeCodeConfig((c) => ({
              ...c,
              systemPromptConfig: { ...c.systemPromptConfig, mode: event.mode },
            }))
          }
          ws.send(JSON.stringify({ type: 'system_prompt_updated' }))
        }
        break

      case 'get_history':
        if (stateProvider) {
          const state = stateProvider()
          ws.send(JSON.stringify({ type: 'history', data: state.messages }))
        }
        break

      default:
        ws.send(JSON.stringify({ type: 'error', error: `Unknown event type: ${event.type}` }))
    }
  } catch (err) {
    ws.send(JSON.stringify({ type: 'error', error: String(err) }))
  }
}

// ── API Helpers ────────────────────────────────────────────────────────────

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function getStateSnapshot(): Record<string, unknown> {
  if (!stateProvider) {
    return { messages: [], model: 'unknown', provider: 'unknown', status: 'idle' }
  }
  return stateProvider()
}

function getSystemPromptInfo(): Record<string, unknown> {
  const config = getSystemPromptConfig()
  let content = ''
  if (existsSync(config.filePath)) {
    try {
      content = readFileSync(config.filePath, 'utf-8')
    } catch {
      content = ''
    }
  }
  return {
    mode: config.mode,
    filePath: config.filePath,
    content,
    exists: existsSync(config.filePath),
  }
}

async function handleUpdateSystemPrompt(req: Request): Promise<Response> {
  const body = (await req.json()) as { content?: string; mode?: string }
  const config = getSystemPromptConfig()

  if (body.content !== undefined) {
    writeFileSync(config.filePath, body.content, 'utf-8')
  }

  if (body.mode === 'replace' || body.mode === 'append') {
    saveFreeCodeConfig((c) => ({
      ...c,
      systemPromptConfig: { ...c.systemPromptConfig, mode: body.mode },
    }))
  }

  return jsonResponse({ ok: true })
}

// ── Prompts API ─────────────────────────────────────────────────────────────

const PROMPTS_DIR = join(process.cwd(), 'agentic-ai-prompt-research', 'prompts')

function getPromptsList() {
  const prompts: Array<{ filename: string; name: string }> = []
  try {
    const files = require('fs').readdirSync(PROMPTS_DIR)
    for (const file of files) {
      if (file.endsWith('.md')) {
        // Extract name from filename (01_main_system_prompt.md -> Main System Prompt)
        const name = file
          .replace(/^\d+_/, '')
          .replace('.md', '')
          .replace(/_/g, ' ')
          .replace(/\b\w/g, l => l.toUpperCase())
        prompts.push({ filename: file, name })
      }
    }
    prompts.sort((a, b) => a.filename.localeCompare(b.filename))
  } catch (err) {
    console.error('[WebView] Failed to read prompts dir:', err)
  }
  return prompts
}

function handleGetPrompt(path: string): Response {
  const filename = path.split('/').pop()
  if (!filename) return jsonResponse({ error: 'Invalid filename' }, 400)

  const filePath = join(PROMPTS_DIR, filename)
  if (!existsSync(filePath)) {
    return jsonResponse({ error: 'Prompt not found' }, 404)
  }

  try {
    const content = readFileSync(filePath, 'utf-8')
    return jsonResponse({ filename, content })
  } catch (err) {
    return jsonResponse({ error: String(err) }, 500)
  }
}

async function handleSavePrompt(path: string, req: Request): Promise<Response> {
  const filename = path.split('/').pop()
  if (!filename) return jsonResponse({ error: 'Invalid filename' }, 400)

  const body = (await req.json()) as { content?: string }
  if (typeof body.content !== 'string') {
    return jsonResponse({ error: 'Content required' }, 400)
  }

  const filePath = join(PROMPTS_DIR, filename)
  try {
    writeFileSync(filePath, body.content, 'utf-8')
    return jsonResponse({ ok: true, filename })
  } catch (err) {
    return jsonResponse({ error: String(err) }, 500)
  }
}

