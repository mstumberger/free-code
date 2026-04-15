/**
 * Copilot Fetch Adapter
 *
 * Intercepts fetch calls from the Anthropic SDK and routes them to
 * GitHub Copilot's chat completions API, translating between
 * Anthropic Messages API format and OpenAI Chat Completions format.
 *
 * The Copilot API (api.githubcopilot.com/chat/completions) is OpenAI-compatible,
 * so this adapter handles the same translation as the Codex adapter but targets
 * the standard /chat/completions endpoint instead of the Codex responses API.
 *
 * Supports:
 * - Text messages (user/assistant)
 * - System prompts
 * - Tool definitions (Anthropic input_schema → OpenAI parameters)
 * - Tool use (tool_use → function_call, tool_result → function/role message)
 * - Streaming SSE translation
 */

import { getCopilotOAuthTokens } from '../../utils/auth.js'
import { CopilotPayloadManager } from './CopilotPayloadManager.js'
import { COPILOT_MODELS_URL } from '../../constants/copilot-oauth.js'
import {
  getFreeCodeConfig,
  saveFreeCodeConfig,
  type CopilotModelInfo,
} from '../../utils/freeCodeConfig.js'

// ── Available Copilot models ──────────────────────────────────────────
// Hardcoded fallback — actual models are fetched from api.githubcopilot.com/models.

// Copilot models available via GitHub Copilot API
// Organized by provider/capability for better UX
export const COPILOT_MODELS = [
  // OpenAI GPT models
  { id: 'gpt-4o', label: 'GPT-4o', description: 'OpenAI - Fast, capable multimodal model' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'OpenAI - Smaller, faster GPT-4o' },
  { id: 'gpt-4.1', label: 'GPT-4.1', description: 'OpenAI - Latest GPT-4.1' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', description: 'OpenAI - Fast GPT-4.1' },
  { id: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', description: 'OpenAI - Smallest GPT-4.1' },
  { id: 'gpt-4-turbo', label: 'GPT-4 Turbo', description: 'OpenAI - GPT-4 Turbo' },
  { id: 'gpt-4', label: 'GPT-4', description: 'OpenAI - Original GPT-4' },
  // OpenAI o-series (reasoning models)
  { id: 'o1', label: 'o1', description: 'OpenAI - Advanced reasoning model' },
  { id: 'o1-mini', label: 'o1 Mini', description: 'OpenAI - Fast reasoning model' },
  { id: 'o1-preview', label: 'o1 Preview', description: 'OpenAI - Preview reasoning model' },
  { id: 'o3-mini', label: 'o3 Mini', description: 'OpenAI - Reasoning model' },
  { id: 'o4-mini', label: 'o4 Mini', description: 'OpenAI - Advanced reasoning' },
  // Anthropic Claude models (via Copilot)
  { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', description: 'Anthropic - Claude Sonnet 4 (May 2025)' },
  { id: 'claude-sonnet-4-20250514-thinking', label: 'Claude Sonnet 4 Thinking', description: 'Anthropic - Sonnet 4 with extended thinking' },
  { id: 'claude-3.5-sonnet', label: 'Claude 3.5 Sonnet', description: 'Anthropic - Claude 3.5 Sonnet' },
  { id: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet (Oct)', description: 'Anthropic - Sonnet 3.5 (October 2024)' },
  { id: 'claude-3.5-sonnet-20240620', label: 'Claude 3.5 Sonnet (Jun)', description: 'Anthropic - Sonnet 3.5 (June 2024)' },
  { id: 'claude-3-opus-20240229', label: 'Claude 3 Opus', description: 'Anthropic - Claude 3 Opus' },
  { id: 'claude-3-sonnet-20240229', label: 'Claude 3 Sonnet', description: 'Anthropic - Claude 3 Sonnet' },
  { id: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku', description: 'Anthropic - Claude 3 Haiku' },
  // Google Gemini models
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', description: 'Google - Latest Gemini Pro' },
  { id: 'gemini-2.0-flash-exp', label: 'Gemini 2.0 Flash Exp', description: 'Google - Experimental Gemini 2.0 Flash' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', description: 'Google - Gemini 2.0 Flash' },
  { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro', description: 'Google - Gemini 1.5 Pro' },
  { id: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash', description: 'Google - Gemini 1.5 Flash' },
  // Meta models
  { id: 'meta-llama-3.1-405b-instruct', label: 'Llama 3.1 405B', description: 'Meta - Llama 3.1 405B Instruct' },
  { id: 'meta-llama-3.1-70b-instruct', label: 'Llama 3.1 70B', description: 'Meta - Llama 3.1 70B Instruct' },
  { id: 'meta-llama-3-70b-instruct', label: 'Llama 3 70B', description: 'Meta - Llama 3 70B Instruct' },
  // Mistral models
  { id: 'mistral-large-2402', label: 'Mistral Large', description: 'Mistral - Large language model' },
  { id: 'mistral-medium', label: 'Mistral Medium', description: 'Mistral - Medium language model' },
  { id: 'mistral-small', label: 'Mistral Small', description: 'Mistral - Small language model' },
  { id: 'codestral', label: 'Codestral', description: 'Mistral - Code-specialized model' },
] as const

export const DEFAULT_COPILOT_MODEL = 'gpt-4.1'

// ── Dynamic model set (updated by fetchCopilotModels) ─────────────────────

let dynamicModelIds = new Set<string>()

/**
 * Check if a model ID is a known Copilot model (hardcoded + dynamically fetched).
 */
export function isCopilotModel(model: string): boolean {
  if (COPILOT_MODELS.some(m => m.id === model)) return true
  if (dynamicModelIds.has(model)) return true
  // Also check cached models from config
  const cached = getFreeCodeConfig().copilotModelsCache
  if (cached?.some(m => m.id === model)) return true
  return false
}

/**
 * Maps Claude model names to corresponding Copilot models.
 */
/**
 * Maps Claude model names to corresponding Copilot models.
 *
 * If the model is already a known Copilot model ID, pass it through.
 * If it looks like a non-Claude model (e.g., grok, gemini), pass it through
 * (the Copilot API will validate). Otherwise map Claude families to defaults.
 */
export function mapClaudeModelToCopilot(claudeModel: string | null): string {
  if (!claudeModel) return DEFAULT_COPILOT_MODEL
  // Known Copilot model — pass through
  if (isCopilotModel(claudeModel)) return claudeModel
  // Non-Claude model IDs — pass through (let Copilot API handle validation)
  const lower = claudeModel.toLowerCase()
  if (!lower.includes('claude') && !lower.includes('opus') && !lower.includes('sonnet') && !lower.includes('haiku')) {
    return claudeModel
  }
  // Claude family → Copilot defaults
  if (lower.includes('opus')) return 'o3-mini'
  if (lower.includes('haiku')) return 'gpt-4.1-mini'
  if (lower.includes('sonnet')) return 'gpt-4.1'
  return DEFAULT_COPILOT_MODEL
}

// ── Fetch models from Copilot API ──────────────────────────────────────────

const MODELS_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

/**
 * Fetch available models from api.githubcopilot.com/models.
 * Caches results in memory and in ~/.free-code.json.
 */
export async function fetchCopilotModels(): Promise<CopilotModelInfo[]> {
  // Check in-memory cache TTL
  const cfg = getFreeCodeConfig()
  if (
    cfg.copilotModelsCache &&
    cfg.copilotModelsCacheTime &&
    Date.now() - cfg.copilotModelsCacheTime < MODELS_CACHE_TTL
  ) {
    return cfg.copilotModelsCache
  }

  const tokens = getCopilotOAuthTokens()
  if (!tokens?.githubToken) {
    return hardcodedFallback()
  }

  try {
    // Get fresh API token
    const apiToken = await getFreshCopilotApiToken()

    const response = await globalThis.fetch(COPILOT_MODELS_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        Accept: 'application/json',
        'Editor-Version': 'vscode/1.95.0',
        'Editor-Plugin-Version': 'copilot/1.0.0',
        'User-Agent': 'GitHubCopilotChat/1.0.0',
      },
    })

    if (!response.ok) {
      return hardcodedFallback()
    }

    const data = (await response.json()) as { data?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>
    const models = parseCopilotModelsResponse(data)

    // Update dynamic model set
    dynamicModelIds = new Set(models.map(m => m.id))

    // Persist to config
    saveFreeCodeConfig(c => ({
      ...c,
      copilotModelsCache: models,
      copilotModelsCacheTime: Date.now(),
    }))

    return models
  } catch {
    return hardcodedFallback()
  }
}

function hardcodedFallback(): CopilotModelInfo[] {
  return COPILOT_MODELS.map(m => ({
    id: m.id,
    name: m.label,
    description: m.description,
  }))
}

function parseCopilotModelsResponse(
  data: { data?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>,
): CopilotModelInfo[] {
  const rawModels = Array.isArray(data) ? data : data.data ?? []
  return rawModels
    .filter((m: Record<string, unknown>) => {
      // Must have an ID
      if (!m.id || typeof m.id !== 'string') return false

      // Filter out non-chat models, but be lenient
      const capabilities = m.capabilities as Record<string, unknown> | undefined
      if (capabilities?.type && capabilities.type !== 'chat' && capabilities.type !== 'completion') {
        // Explicitly exclude vision-only or other non-text capabilities
        if (['vision', 'embedding', 'image'].includes(capabilities.type as string)) return false
      }

      // Exclude known non-chat model IDs
      const id = (m.id as string).toLowerCase()
      const excluded = ['embedding', 'image', 'vision', 'tts', 'stt', 'audio', 'moderation']
      if (excluded.some(ex => id.includes(ex))) return false

      return true
    })
    .map((m: Record<string, unknown>) => {
      const id = m.id as string
      const name = (m.name as string) || id
      const provider = (m.provider as string) || inferProviderFromId(id)
      const description = (m.description as string) || `${provider} - ${name}`

      return { id, name, provider, description }
    })
}

/**
 * Infer provider name from model ID.
 */
function inferProviderFromId(modelId: string): string {
  const lower = modelId.toLowerCase()
  if (lower.includes('gpt') || lower.includes('o1') || lower.includes('o3') || lower.includes('o4')) return 'OpenAI'
  if (lower.includes('claude')) return 'Anthropic'
  if (lower.includes('gemini')) return 'Google'
  if (lower.includes('llama')) return 'Meta'
  if (lower.includes('mistral') || lower.includes('codestral')) return 'Mistral'
  if (lower.includes('deepseek')) return 'DeepSeek'
  if (lower.includes('qwen')) return 'Alibaba'
  if (lower.includes('grok')) return 'xAI'
  return 'Unknown'
}

/**
 * Sort key for Copilot models - groups by provider and capability.
 */
function copilotModelSortKey(model: CopilotModelInfo): string {
  const id = model.id.toLowerCase()
  const provider = (model.provider || inferProviderFromId(id)).toLowerCase()

  // Priority order for providers
  const providerPriority: Record<string, number> = {
    openai: 1,
    anthropic: 2,
    google: 3,
    meta: 4,
    mistral: 5,
  }

  const priority = providerPriority[provider] ?? 99

  // Within each provider, sort by capability tier
  let tier = 99
  if (id.includes('o4') || id.includes('gpt-4o')) tier = 1
  else if (id.includes('o3') || id.includes('gpt-4.1')) tier = 2
  else if (id.includes('o1') || id.includes('claude-sonnet-4')) tier = 3
  else if (id.includes('gpt-4')) tier = 4
  else if (id.includes('claude-3.5')) tier = 5
  else if (id.includes('claude-3-opus')) tier = 6
  else if (id.includes('gemini-2.5')) tier = 7
  else if (id.includes('gemini-2')) tier = 8

  return `${priority.toString().padStart(2, '0')}-${tier.toString().padStart(2, '0')}-${id}`
}

/**
 * Get cached Copilot model options for the model picker (synchronous).
 * Falls back to hardcoded list if no cache available.
 * Models are sorted by provider and capability for better UX.
 */
export function getCachedCopilotModelOptions(): Array<{
  value: string
  label: string
  description: string
}> {
  const cfg = getFreeCodeConfig()
  const cached = cfg.copilotModelsCache

  let models: CopilotModelInfo[]

  if (cached && cached.length > 0) {
    models = cached
  } else {
    // Fallback to hardcoded
    models = COPILOT_MODELS.map(m => ({
      id: m.id,
      name: m.label,
      description: m.description,
    }))
  }

  // Sort by provider and capability
  models.sort((a, b) => {
    const keyA = copilotModelSortKey(a)
    const keyB = copilotModelSortKey(b)
    return keyA.localeCompare(keyB)
  })

  return models.map(m => ({
    value: m.id,
    label: m.name || m.id,
    description: m.description || `${m.provider ?? inferProviderFromId(m.id)} via GitHub Copilot`,
  }))
}

// ── Types ───────────────────────────────────────────────────────────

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

// ── Tool translation ─────────────────────────────────────────────────

function translateTools(
  anthropicTools: AnthropicTool[],
): Array<{
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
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

// ── Message translation ──────────────────────────────────────────────

function translateMessages(
  anthropicMessages: AnthropicMessage[],
): Array<{ role: string; content?: string | null; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>; tool_call_id?: string }> {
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
      if (text) openaiMsg.content = text
      else openaiMsg.content = null
      if (toolCalls.length > 0) openaiMsg.tool_calls = toolCalls
      openaiMessages.push(openaiMsg)
    } else if (msg.role === 'user') {
      // Process user message blocks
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

      // Add text content as user message
      if (textParts.length > 0) {
        openaiMessages.push({
          role: 'user',
          content: textParts.join('\n'),
        })
      }

      // Add tool results
      for (const result of toolResults) {
        openaiMessages.push(result)
      }
    }
  }

  return openaiMessages as Array<{ role: string; content?: string | null; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>; tool_call_id?: string }>
}

// ── Full request translation ────────────────────────────────────────

function translateToCopilotBody(anthropicBody: Record<string, unknown>): {
  copilotBody: Record<string, unknown>
  copilotModel: string
} {
  const anthropicMessages = (anthropicBody.messages || []) as AnthropicMessage[]
  const systemPrompt = anthropicBody.system as
    | string
    | Array<{ type: string; text?: string; cache_control?: unknown }>
    | undefined
  const claudeModel = anthropicBody.model as string
  const anthropicTools = (anthropicBody.tools || []) as AnthropicTool[]

  const copilotModel = mapClaudeModelToCopilot(claudeModel)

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
  const messages = translateMessages(anthropicMessages)

  const copilotBody: Record<string, unknown> = {
    model: copilotModel,
    stream: true,
    messages: [...systemMessages, ...messages],
  }

  // Add tools if present
  if (anthropicTools.length > 0) {
    copilotBody.tools = translateTools(anthropicTools)
    copilotBody.tool_choice = 'auto'
  }

  return { copilotBody, copilotModel }
}

// ── Response translation: Copilot SSE → Anthropic SSE ─────────────────

function formatSSE(event: string, data: string): string {
  return `event: ${event}\ndata: ${data}\n\n`
}

interface ToolCallState {
  id: string
  name: string
  arguments: string
}

async function translateCopilotStreamToAnthropic(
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

      // Emit Anthropic message_start
      controller.enqueue(
        encoder.encode(
          formatSSE(
            'message_start',
            JSON.stringify({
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
            }),
          ),
        ),
      )

      controller.enqueue(
        encoder.encode(formatSSE('ping', JSON.stringify({ type: 'ping' }))),
      )

      let currentTextBlockStarted = false
      const pendingToolCalls = new Map<number, ToolCallState>()
      let hadToolCalls = false

      try {
        const reader = copilotResponse.body?.getReader()
        if (!reader) {
          controller.close()
          return
        }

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
            try {
              chunk = JSON.parse(dataStr)
            } catch {
              continue
            }

            const choices = chunk.choices as
              | Array<Record<string, unknown>>
              | undefined
            if (!choices?.length) {
              // Maybe usage info in the final chunk
              const usage = chunk.usage as
                | { prompt_tokens?: number; completion_tokens?: number }
                | undefined
              if (usage) {
                inputTokens = usage.prompt_tokens ?? inputTokens
                outputTokens = usage.completion_tokens ?? outputTokens
              }
              continue
            }

            const choice = choices[0]!
            const delta = choice.delta as Record<string, unknown> | undefined
            const finishReason = choice.finish_reason as string | null

            // ── Tool calls in delta ───────────────────────────
            if (delta?.tool_calls) {
              const toolCallDeltas = delta.tool_calls as Array<{
                index: number
                id?: string
                type?: string
                function?: { name?: string; arguments?: string }
              }>

              for (const tc of toolCallDeltas) {
                const idx = tc.index
                if (!pendingToolCalls.has(idx)) {
                  // New tool call — close text block if open
                  if (currentTextBlockStarted) {
                    controller.enqueue(
                      encoder.encode(
                        formatSSE(
                          'content_block_stop',
                          JSON.stringify({
                            type: 'content_block_stop',
                            index: contentBlockIndex,
                          }),
                        ),
                      ),
                    )
                    contentBlockIndex++
                    currentTextBlockStarted = false
                  }

                  const id = tc.id || `toolu_${Date.now()}_${idx}`
                  const name = tc.function?.name || ''
                  pendingToolCalls.set(idx, { id, name, arguments: '' })
                  hadToolCalls = true

                  // Start tool_use block
                  controller.enqueue(
                    encoder.encode(
                      formatSSE(
                        'content_block_start',
                        JSON.stringify({
                          type: 'content_block_start',
                          index: contentBlockIndex,
                          content_block: {
                            type: 'tool_use',
                            id,
                            name,
                            input: {},
                          },
                        }),
                      ),
                    ),
                  )
                }

                // Accumulate arguments
                const argsDelta = tc.function?.arguments || ''
                if (argsDelta) {
                  const state = pendingToolCalls.get(idx)!
                  state.arguments += argsDelta
                  controller.enqueue(
                    encoder.encode(
                      formatSSE(
                        'content_block_delta',
                        JSON.stringify({
                          type: 'content_block_delta',
                          index: contentBlockIndex,
                          delta: {
                            type: 'input_json_delta',
                            partial_json: argsDelta,
                          },
                        }),
                      ),
                    ),
                  )
                }
              }
            }

            // ── Text content ─────────────────────────────────
            if (
              delta?.content &&
              typeof delta.content === 'string' &&
              delta.content.length > 0
            ) {
              if (!currentTextBlockStarted) {
                controller.enqueue(
                  encoder.encode(
                    formatSSE(
                      'content_block_start',
                      JSON.stringify({
                        type: 'content_block_start',
                        index: contentBlockIndex,
                        content_block: { type: 'text', text: '' },
                      }),
                    ),
                  ),
                )
                currentTextBlockStarted = true
              }
              controller.enqueue(
                encoder.encode(
                  formatSSE(
                    'content_block_delta',
                    JSON.stringify({
                      type: 'content_block_delta',
                      index: contentBlockIndex,
                      delta: { type: 'text_delta', text: delta.content },
                    }),
                  ),
                ),
              )
              outputTokens += 1
            }

            // ── Finish ────────────────────────────────────────
            if (finishReason) {
              // Close text block
              if (currentTextBlockStarted) {
                controller.enqueue(
                  encoder.encode(
                    formatSSE(
                      'content_block_stop',
                      JSON.stringify({
                        type: 'content_block_stop',
                        index: contentBlockIndex,
                      }),
                    ),
                  ),
                )
                contentBlockIndex++
                currentTextBlockStarted = false
              }

              // Close tool call blocks
              for (const [idx, _state] of pendingToolCalls) {
                controller.enqueue(
                  encoder.encode(
                    formatSSE(
                      'content_block_stop',
                      JSON.stringify({
                        type: 'content_block_stop',
                        index: contentBlockIndex,
                      }),
                    ),
                  ),
                )
                contentBlockIndex++
                pendingToolCalls.delete(idx)
              }
            }
          }
        }
      } catch (err) {
        if (!currentTextBlockStarted) {
          controller.enqueue(
            encoder.encode(
              formatSSE(
                'content_block_start',
                JSON.stringify({
                  type: 'content_block_start',
                  index: contentBlockIndex,
                  content_block: { type: 'text', text: '' },
                }),
              ),
            ),
          )
          currentTextBlockStarted = true
        }
        controller.enqueue(
          encoder.encode(
            formatSSE(
              'content_block_delta',
              JSON.stringify({
                type: 'content_block_delta',
                index: contentBlockIndex,
                delta: {
                  type: 'text_delta',
                  text: `\n\n[Error: ${String(err)}]`,
                },
              }),
            ),
          ),
        )
      }

      // Close any remaining open blocks
      if (currentTextBlockStarted) {
        controller.enqueue(
          encoder.encode(
            formatSSE(
              'content_block_stop',
              JSON.stringify({
                type: 'content_block_stop',
                index: contentBlockIndex,
              }),
            ),
          ),
        )
      }

      // Close any remaining tool calls
      for (const [_idx, _state] of pendingToolCalls) {
        controller.enqueue(
          encoder.encode(
            formatSSE(
              'content_block_stop',
              JSON.stringify({
                type: 'content_block_stop',
                index: contentBlockIndex,
              }),
            ),
          ),
        )
      }

      // Final message
      const stopReason = hadToolCalls ? 'tool_use' : 'end_turn'
      controller.enqueue(
        encoder.encode(
          formatSSE(
            'message_delta',
            JSON.stringify({
              type: 'message_delta',
              delta: { stop_reason: stopReason, stop_sequence: null },
              usage: { output_tokens: outputTokens },
            }),
          ),
        ),
      )
      controller.enqueue(
        encoder.encode(
          formatSSE(
            'message_stop',
            JSON.stringify({
              type: 'message_stop',
              usage: { input_tokens: inputTokens, output_tokens: outputTokens },
            }),
          ),
        ),
      )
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

// ── Copilot API token refresh ─────────────────────────────────────────

/**
 * Gets a fresh Copilot API token, refreshing if needed.
 * The Copilot API token is short-lived (~30 min), so we refresh it
 * by re-exchanging the stored GitHub OAuth token.
 */
async function getFreshCopilotApiToken(): Promise<string> {
  const tokens = getCopilotOAuthTokens()
  if (!tokens?.githubToken) {
    throw new Error('No Copilot GitHub token found. Run /login with Copilot first.')
  }

  // Check if current API token is still valid
  if (tokens.apiToken && tokens.expiresAt > Date.now() + 60_000) {
    return tokens.apiToken
  }

  // Refresh: re-exchange GitHub token for new Copilot API token
  const { exchangeCopilotApiToken } = await import(
    '../oauth/copilot-client.js'
  )
  const newTokens = await exchangeCopilotApiToken(tokens.githubToken)

  // Save the refreshed tokens
  const { saveCopilotOAuthTokens } = await import('../../utils/auth.js')
  saveCopilotOAuthTokens(newTokens)

  return newTokens.apiToken
}

// ── Main fetch interceptor ──────────────────────────────────────────

/**
 * Creates a fetch function that intercepts Anthropic API calls and routes them to Copilot.
 */
export function createCopilotFetch(
  _apiToken: string,
): (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input)

    // Only intercept Anthropic API message calls
    if (!url.includes('/v1/messages')) {
      return globalThis.fetch(input, init)
    }

    // Parse the Anthropic request body
    let anthropicBody: Record<string, unknown>
    try {
      const bodyText =
        init?.body instanceof ReadableStream
          ? await new Response(init.body).text()
          : typeof init?.body === 'string'
            ? init.body
            : '{}'
      anthropicBody = JSON.parse(bodyText)
    } catch {
      anthropicBody = {}
    }

    // Get fresh API token (auto-refreshes if expired)
    const apiToken = await getFreshCopilotApiToken()

    // Use OOP payload manager for correct routing per model type
    const manager = new CopilotPayloadManager(apiToken)
    return manager.send(anthropicBody)
  }
}
