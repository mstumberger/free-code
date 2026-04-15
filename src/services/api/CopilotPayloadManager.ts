/**
 * CopilotPayloadManager
 *
 * OOP manager that builds correct payloads for the GitHub Copilot API
 * depending on the model type being used. Different models (Claude, OpenAI,
 * Codex, Gemini) may require different payload formats or endpoint routing.
 *
 * Responsibilities:
 * - Detect model type from model ID
 * - Build OpenAI Chat Completions payload (standard)
 * - Build Anthropic Messages payload (for Claude models when needed)
 * - Route to correct Copilot endpoint
 * - Translate responses back to Anthropic format
 */

import { isCodexModel, translateToCodexBody, translateCodexStreamToAnthropic, createCodexFetch } from './codex-fetch-adapter.js'
import { getCodexOAuthTokens } from '../../utils/auth.js'
import { getFreeCodeConfig } from '../../utils/freeCodeConfig.js'

// ── Model type classification ──────────────────────────────────────────

export type ModelType = 'openai' | 'claude' | 'codex' | 'gemini' | 'unknown'

const CLAUDE_PATTERNS = ['claude', 'opus', 'sonnet', 'haiku']
const CODEX_PATTERN = /^gpt-5\.\d+-codex$/
const GEMINI_PATTERNS = ['gemini']
const OPENAI_PATTERNS = ['gpt-', 'o3-', 'o4-', 'chatgpt']

/**
 * Detect the model type from a model ID string.
 */
export function detectModelType(modelId: string): ModelType {
  const lower = modelId.toLowerCase()

  if (CODEX_PATTERN.test(lower) || isCodexModel(modelId)) return 'codex'
  if (CLAUDE_PATTERNS.some(p => lower.includes(p))) return 'claude'
  if (GEMINI_PATTERNS.some(p => lower.includes(p))) return 'gemini'
  if (OPENAI_PATTERNS.some(p => lower.startsWith(p))) return 'openai'

  return 'unknown'
}

// ── Anthropic Messages format types ────────────────────────────────────

interface AnthropicContentBlock {
  type: string
  text?: string
  id?: string
  name?: string
  input?: Record<string, unknown>
  tool_use_id?: string
  content?: string | AnthropicContentBlock[]
  [key: string]: unknown
}

interface AnthropicMessage {
  role: string
  content: string | AnthropicContentBlock[]
}

interface AnthropicTool {
  name: string
  description?: string
  input_schema?: Record<string, unknown>
}

// ── Copilot endpoints ──────────────────────────────────────────────────

const COPILOT_CHAT_URL = 'https://api.githubcopilot.com/chat/completions'
const COPILOT_ANTHROPIC_URL = 'https://api.githubcopilot.com/anthropic/v1/messages'
const CODEX_COPILOT_ENDPOINTS = [
  'https://api.githubcopilot.com/openai/responses',
  'https://api.githubcopilot.com/v1/responses',
] as const

// ── Common headers ─────────────────────────────────────────────────────

function copilotHeaders(apiToken: string, extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    Authorization: `Bearer ${apiToken}`,
    'Editor-Version': 'vscode/1.95.0',
    'Editor-Plugin-Version': 'copilot/1.0.0',
    'Openai-Organization': 'github-copilot',
    'Openai-Intent': 'conversation-panel',
    'User-Agent': 'GitHubCopilotChat/1.0.0',
    ...extra,
  }
}

const CODEX_HEADERS: Record<string, string> = {
  'OpenAI-Beta': 'responses=experimental',
}

// ── Payload Manager ────────────────────────────────────────────────────

export class CopilotPayloadManager {
  private readonly apiToken: string

  constructor(apiToken: string) {
    this.apiToken = apiToken
  }

  /**
   * Main entry point: build the correct payload, send it to the right
   * Copilot endpoint, and translate the response back to Anthropic format.
   */
  async send(anthropicBody: Record<string, unknown>): Promise<Response> {
    const model = anthropicBody.model as string | undefined
    const modelType = model ? detectModelType(model) : 'unknown'

    switch (modelType) {
      case 'codex':
        return this.sendCodex(anthropicBody)
      case 'claude':
        return this.sendClaude(anthropicBody)
      default:
        return this.sendOpenAI(anthropicBody)
    }
  }

  // ── OpenAI Chat Completions (default path) ─────────────────────────

  private async sendOpenAI(anthropicBody: Record<string, unknown>): Promise<Response> {
    const payload = this.buildOpenAIPayload(anthropicBody)
    const model = payload.model as string

    const response = await globalThis.fetch(COPILOT_CHAT_URL, {
      method: 'POST',
      headers: copilotHeaders(this.apiToken),
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      return this.makeErrorResponse(response)
    }

    return this.translateStreamToAnthropic(response, model)
  }

  // ── Claude model handling ──────────────────────────────────────────

  private async sendClaude(anthropicBody: Record<string, unknown>): Promise<Response> {
    // Strategy: Try Anthropic Messages format via Copilot's proxy first for Claude models.
    // If that fails, try OpenAI Chat Completions format.
    // DO NOT automatically switch models - user must explicitly request it.

    const modelType = detectModelType(anthropicBody.model as string)
    const requestedModel = anthropicBody.model as string

    // Attempt 1: Try Anthropic Messages format via Copilot proxy FIRST for Claude models
    // This is the correct endpoint for newer Claude models like claude-opus-4.6
    const anthropicPayload = this.buildAnthropicPayload(anthropicBody)

    const attempt1 = await globalThis.fetch(COPILOT_ANTHROPIC_URL, {
      method: 'POST',
      headers: copilotHeaders(this.apiToken, { Accept: 'text/event-stream' }),
      body: JSON.stringify(anthropicPayload),
    })

    if (attempt1.ok) {
      // Response is already in Anthropic format — pass through
      return attempt1
    }

    const errBody1 = await attempt1.text().catch(() => '')

    // Attempt 2: Try OpenAI Chat Completions format as fallback
    const openaiPayload = this.buildOpenAIPayload(anthropicBody, { capMaxTokens: true })
    const model = openaiPayload.model as string

    const attempt2 = await globalThis.fetch(COPILOT_CHAT_URL, {
      method: 'POST',
      headers: copilotHeaders(this.apiToken),
      body: JSON.stringify(openaiPayload),
    })

    if (attempt2.ok) {
      return this.translateStreamToAnthropic(attempt2, model)
    }

    const errBody2 = await attempt2.text().catch(() => '')

    // Both attempts failed - return error, DO NOT automatically switch models
    // Suggest best alternative based on requested model
    let suggestion = ''
    if (requestedModel.toLowerCase().includes('opus')) {
      suggestion = ' For Opus-like quality on Copilot, try: claude-sonnet-4-20250514'
    } else if (requestedModel.toLowerCase().includes('haiku')) {
      suggestion = ' For fast models on Copilot, try: gpt-4.1-mini'
    } else if (requestedModel.toLowerCase().includes('sonnet')) {
      suggestion = ' Try: claude-sonnet-4-20250514 or claude-3.5-sonnet'
    }

    return this.makeErrorResponse(400,
      `Model "${requestedModel}" is not available through GitHub Copilot. ` +
      `Anthropic proxy error (attempt 1): ${errBody1.slice(0, 100)}. ` +
      `Copilot API error (attempt 2): ${errBody2.slice(0, 100)}. ` +
      `\n\nUse /model to select a different model.` + suggestion +
      `\n\nPopular Copilot models: gpt-4o, gpt-4.1, o3-mini, claude-sonnet-4-20250514, claude-3.5-sonnet, gemini-2.5-pro. ` +
      `Or use /provider anthropic to access the full range of Anthropic models including opus-4.6.`,
    )
  }

  // ── Codex model handling ───────────────────────────────────────────

  private async sendCodex(anthropicBody: Record<string, unknown>): Promise<Response> {
    const { codexBody, codexModel } = translateToCodexBody(anthropicBody)

    // Try each Copilot Responses endpoint
    for (const endpoint of CODEX_COPILOT_ENDPOINTS) {
      const response = await globalThis.fetch(endpoint, {
        method: 'POST',
        headers: copilotHeaders(this.apiToken, CODEX_HEADERS),
        body: JSON.stringify(codexBody),
      })

      if (response.ok) {
        return translateCodexStreamToAnthropic(response, codexModel)
      }

      if (response.status === 404) continue

      const errorText = await response.text().catch(() => '')
      if (errorText.includes('unsupported_api_for_model') || errorText.includes('not accessible')) {
        continue
      }

      return this.makeErrorResponse(response.status, `Copilot Codex API error: ${errorText}`)
    }

    // Fall back to Codex (ChatGPT) tokens if available
    const codexTokens = getCodexOAuthTokens()
    if (codexTokens?.accessToken) {
      const codexFetch = createCodexFetch(codexTokens.accessToken)
      return codexFetch(COPILOT_CHAT_URL, { method: 'POST' })
    }

    return this.makeErrorResponse(400,
      'Codex models require the Responses API. Copilot does not currently expose a Responses endpoint. ' +
      'To use Codex models, run /login with OpenAI/Codex to authenticate directly.',
    )
  }

  // ── Payload builders ───────────────────────────────────────────────

  /**
   * Build an OpenAI Chat Completions payload from Anthropic Messages format.
   */
  private buildOpenAIPayload(
    anthropicBody: Record<string, unknown>,
    opts?: { capMaxTokens?: boolean },
  ): Record<string, unknown> {
    const anthropicMessages = (anthropicBody.messages || []) as AnthropicMessage[]
    const systemPrompt = anthropicBody.system as
      | string
      | Array<{ type: string; text?: string; cache_control?: unknown }>
      | undefined
    const claudeModel = anthropicBody.model as string
    const anthropicTools = (anthropicBody.tools || []) as AnthropicTool[]

    const copilotModel = this.resolveModel(claudeModel)

    // Build system message
    const systemMessages: Array<{ role: string; content: string }> = []
    if (systemPrompt) {
      const systemText =
        typeof systemPrompt === 'string'
          ? systemPrompt
          : Array.isArray(systemPrompt)
            ? systemPrompt
                .filter(b => b.type === 'text' && typeof b.text === 'string')
                .map(b => b.text!)
                .join('\n')
            : ''
      if (systemText) {
        systemMessages.push({ role: 'system', content: systemText })
      }
    }

    // Convert messages
    const messages = this.translateMessagesToOpenAI(anthropicMessages)

    // Determine max_tokens
    let maxTokens = (anthropicBody.max_tokens as number) || 16384
    if (opts?.capMaxTokens && maxTokens > 16384) {
      maxTokens = 16384
    }

    const payload: Record<string, unknown> = {
      model: copilotModel,
      stream: true,
      max_tokens: maxTokens,
      messages: [...systemMessages, ...messages],
    }

    // Add tools if present
    if (anthropicTools.length > 0) {
      payload.tools = this.translateToolsToOpenAI(anthropicTools)
      // Some models don't support tool_choice — only set for non-Claude models
      const modelType = detectModelType(claudeModel)
      if (modelType !== 'claude') {
        payload.tool_choice = 'auto'
      }
    }

    return payload
  }

  /**
   * Build an Anthropic Messages API payload (pass-through with model swap).
   * Used as fallback when OpenAI format fails for Claude models.
   */
  private buildAnthropicPayload(anthropicBody: Record<string, unknown>): Record<string, unknown> {
    // Clone the body and keep the Anthropic format as-is
    // The Copilot proxy should accept native Anthropic format for Claude models
    return { ...anthropicBody, stream: true }
  }

  // ── Model resolution ───────────────────────────────────────────────

  /**
   * Resolve a model ID to the correct Copilot model ID.
   */
  private resolveModel(modelId: string): string {
    const modelType = detectModelType(modelId)

    // For Claude models, always pass through to let Copilot API validate
    // Copilot may support newer Claude models that aren't in our hardcoded list
    if (modelType === 'claude') {
      return modelId
    }

    // Non-Claude, non-Codex models — check if Copilot knows them
    if (modelType !== 'claude' && modelType !== 'codex') {
      if (this.isCopilotModel(modelId)) return modelId
    }

    // Pass through unknown models - let Copilot API validate
    return modelId
  }

  /**
   * Map a Claude model to a fallback Copilot model when direct routing fails.
   */
  private mapClaudeToFallback(claudeModel: string): string {
    const lower = claudeModel.toLowerCase()
    if (lower.includes('opus')) return 'o3-mini'
    if (lower.includes('haiku')) return 'gpt-4.1-mini'
    if (lower.includes('sonnet')) return 'gpt-4.1'
    return 'gpt-4.1'
  }

  /**
   * Check if a model ID is a known Copilot model.
   */
  private isCopilotModel(modelId: string): boolean {
    if (isCodexModel(modelId)) return false

    // Check hardcoded list
    const hardcoded = [
      'gpt-4o', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano',
      'o3-mini', 'o4-mini',
      'claude-sonnet-4-20250514', 'claude-3.5-sonnet',
      'gemini-2.0-flash', 'gemini-2.5-pro',
    ]
    if (hardcoded.includes(modelId)) return true

    // Check cached Copilot models from config
    const cached = getFreeCodeConfig().copilotModelsCache
    if (cached?.some(m => m.id === modelId)) return true

    return false
  }

  // ── Message translation ────────────────────────────────────────────

  private translateMessagesToOpenAI(
    anthropicMessages: AnthropicMessage[],
  ): Array<Record<string, unknown>> {
    const openaiMessages: Array<Record<string, unknown>> = []
    let toolCallCounter = 0

    for (const msg of anthropicMessages) {
      if (typeof msg.content === 'string') {
        openaiMessages.push({ role: msg.role, content: msg.content })
        continue
      }

      if (!Array.isArray(msg.content)) continue

      if (msg.role === 'assistant') {
        let text = ''
        const toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> = []

        for (const block of msg.content) {
          if (block.type === 'text' && typeof block.text === 'string') {
            text += block.text
          } else if (block.type === 'tool_use') {
            toolCalls.push({
              id: block.id || `call_${toolCallCounter++}`,
              type: 'function',
              function: {
                name: block.name || '',
                arguments: JSON.stringify(block.input || {}),
              },
            })
          }
        }

        const openaiMsg: Record<string, unknown> = { role: 'assistant' }
        openaiMsg.content = text || null
        if (toolCalls.length > 0) openaiMsg.tool_calls = toolCalls
        openaiMessages.push(openaiMsg)
      } else if (msg.role === 'user') {
        const textParts: string[] = []
        const toolResults: Array<Record<string, unknown>> = []

        for (const block of msg.content) {
          if (block.type === 'tool_result') {
            let resultContent = ''
            if (typeof block.content === 'string') {
              resultContent = block.content
            } else if (Array.isArray(block.content)) {
              resultContent = block.content
                .map(c => {
                  if (c.type === 'text') return c.text
                  if (c.type === 'image') return '[Image data attached]'
                  return ''
                })
                .join('\n')
            }
            toolResults.push({
              role: 'tool',
              tool_call_id: block.tool_use_id || `call_${toolCallCounter++}`,
              content: resultContent || '',
            })
          } else if (block.type === 'text' && typeof block.text === 'string') {
            textParts.push(block.text)
          }
        }

        if (textParts.length > 0) {
          openaiMessages.push({ role: 'user', content: textParts.join('\n') })
        }

        for (const result of toolResults) {
          openaiMessages.push(result)
        }
      }
    }

    return openaiMessages
  }

  // ── Tool translation ───────────────────────────────────────────────

  private translateToolsToOpenAI(
    anthropicTools: AnthropicTool[],
  ): Array<{
    type: 'function'
    function: { name: string; description: string; parameters: Record<string, unknown> }
  }> {
    return anthropicTools.map(tool => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description || '',
        parameters: tool.input_schema || { type: 'object', properties: {} },
      },
    }))
  }

  // ── Response translation: OpenAI SSE → Anthropic SSE ──────────────

  private async translateStreamToAnthropic(
    copilotResponse: Response,
    copilotModel: string,
  ): Promise<Response> {
    const messageId = `msg_copilot_${Date.now()}`

    const readable = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        let contentBlockIndex = 0
        let outputTokens = 0
        let inputTokens = 0

        controller.enqueue(
          encoder.encode(
            formatSSE('message_start', JSON.stringify({
              type: 'message_start',
              message: {
                id: messageId,
                type: 'message',
                role: 'assistant',
                content: [],
                model: copilotModel,
                stop_reason: null,
                stop_sequence: null,
                usage: { input_tokens: 0, output_tokens: 0 },
              },
            })),
          ),
        )
        controller.enqueue(encoder.encode(formatSSE('ping', JSON.stringify({ type: 'ping' }))))

        let currentTextBlockStarted = false
        const pendingToolCalls = new Map<number, { id: string; name: string; arguments: string }>()
        let hadToolCalls = false

        try {
          const reader = copilotResponse.body?.getReader()
          if (!reader) { controller.close(); return }

          const decoder = new TextDecoder()
          let buffer = ''

          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              const trimmed = line.trim()
              if (!trimmed || trimmed.startsWith('event: ')) continue
              if (!trimmed.startsWith('data: ')) continue

              const dataStr = trimmed.slice(6)
              if (dataStr === '[DONE]') continue

              let chunk: Record<string, unknown>
              try { chunk = JSON.parse(dataStr) } catch { continue }

              const choices = chunk.choices as Array<Record<string, unknown>> | undefined
              if (!choices?.length) {
                const usage = chunk.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined
                if (usage) {
                  inputTokens = usage.prompt_tokens ?? inputTokens
                  outputTokens = usage.completion_tokens ?? outputTokens
                }
                continue
              }

              const choice = choices[0]!
              const delta = choice.delta as Record<string, unknown> | undefined
              const finishReason = choice.finish_reason as string | null

              // Tool calls
              if (delta?.tool_calls) {
                const tcDeltas = delta.tool_calls as Array<{
                  index: number; id?: string; type?: string
                  function?: { name?: string; arguments?: string }
                }>

                for (const tc of tcDeltas) {
                  const idx = tc.index
                  if (!pendingToolCalls.has(idx)) {
                    if (currentTextBlockStarted) {
                      controller.enqueue(encoder.encode(formatSSE('content_block_stop', JSON.stringify({ type: 'content_block_stop', index: contentBlockIndex }))))
                      contentBlockIndex++
                      currentTextBlockStarted = false
                    }
                    const id = tc.id || `toolu_${Date.now()}_${idx}`
                    const name = tc.function?.name || ''
                    pendingToolCalls.set(idx, { id, name, arguments: '' })
                    hadToolCalls = true
                    controller.enqueue(encoder.encode(formatSSE('content_block_start', JSON.stringify({
                      type: 'content_block_start', index: contentBlockIndex,
                      content_block: { type: 'tool_use', id, name, input: {} },
                    }))))
                  }
                  const argsDelta = tc.function?.arguments || ''
                  if (argsDelta) {
                    const state = pendingToolCalls.get(idx)!
                    state.arguments += argsDelta
                    controller.enqueue(encoder.encode(formatSSE('content_block_delta', JSON.stringify({
                      type: 'content_block_delta', index: contentBlockIndex,
                      delta: { type: 'input_json_delta', partial_json: argsDelta },
                    }))))
                  }
                }
              }

              // Text content
              if (delta?.content && typeof delta.content === 'string' && delta.content.length > 0) {
                if (!currentTextBlockStarted) {
                  controller.enqueue(encoder.encode(formatSSE('content_block_start', JSON.stringify({
                    type: 'content_block_start', index: contentBlockIndex,
                    content_block: { type: 'text', text: '' },
                  }))))
                  currentTextBlockStarted = true
                }
                controller.enqueue(encoder.encode(formatSSE('content_block_delta', JSON.stringify({
                  type: 'content_block_delta', index: contentBlockIndex,
                  delta: { type: 'text_delta', text: delta.content },
                }))))
                outputTokens += 1
              }

              // Finish
              if (finishReason) {
                if (currentTextBlockStarted) {
                  controller.enqueue(encoder.encode(formatSSE('content_block_stop', JSON.stringify({ type: 'content_block_stop', index: contentBlockIndex }))))
                  contentBlockIndex++
                  currentTextBlockStarted = false
                }
                for (const [idx] of pendingToolCalls) {
                  controller.enqueue(encoder.encode(formatSSE('content_block_stop', JSON.stringify({ type: 'content_block_stop', index: contentBlockIndex }))))
                  contentBlockIndex++
                  pendingToolCalls.delete(idx)
                }
              }
            }
          }
        } catch (err) {
          if (!currentTextBlockStarted) {
            controller.enqueue(encoder.encode(formatSSE('content_block_start', JSON.stringify({
              type: 'content_block_start', index: contentBlockIndex,
              content_block: { type: 'text', text: '' },
            }))))
            currentTextBlockStarted = true
          }
          controller.enqueue(encoder.encode(formatSSE('content_block_delta', JSON.stringify({
            type: 'content_block_delta', index: contentBlockIndex,
            delta: { type: 'text_delta', text: `\n\n[Error: ${String(err)}]` },
          }))))
        }

        // Close remaining blocks
        if (currentTextBlockStarted) {
          controller.enqueue(encoder.encode(formatSSE('content_block_stop', JSON.stringify({ type: 'content_block_stop', index: contentBlockIndex }))))
        }
        for (const [_idx] of pendingToolCalls) {
          controller.enqueue(encoder.encode(formatSSE('content_block_stop', JSON.stringify({ type: 'content_block_stop', index: contentBlockIndex }))))
        }

        const stopReason = hadToolCalls ? 'tool_use' : 'end_turn'
        controller.enqueue(encoder.encode(formatSSE('message_delta', JSON.stringify({
          type: 'message_delta',
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: outputTokens },
        }))))
        controller.enqueue(encoder.encode(formatSSE('message_stop', JSON.stringify({
          type: 'message_stop',
          usage: { input_tokens: inputTokens, output_tokens: outputTokens },
        }))))
        controller.close()
      },
    })

    return new Response(readable, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'x-request-id': messageId,
      },
    })
  }

  // ── Error helpers ──────────────────────────────────────────────────

  private async makeErrorResponse(statusOrResponse: number | Response, message?: string): Promise<Response> {
    if (typeof statusOrResponse === 'object') {
      const status = statusOrResponse.status
      const errorText = message ?? await statusOrResponse.text().catch(() => 'Unknown error')
      return new Response(JSON.stringify({
        type: 'error',
        error: { type: 'api_error', message: `Copilot API error (${status}): ${errorText}` },
      }), { status, headers: { 'Content-Type': 'application/json' } })
    }

    return new Response(JSON.stringify({
      type: 'error',
      error: { type: 'api_error', message: `Copilot API error (${statusOrResponse}): ${message}` },
    }), { status: statusOrResponse, headers: { 'Content-Type': 'application/json' } })
  }
}

// ── SSE helper ─────────────────────────────────────────────────────────

function formatSSE(event: string, data: string): string {
  return `event: ${event}\ndata: ${data}\n\n`
}
