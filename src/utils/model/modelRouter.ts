/**
 * Model Router — resolves which model to use based on context.
 *
 * Priority:
 * 1. Per-skill/subagent override from ~/.free-code.json
 * 2. Per-provider model family mapping from ~/.free-code.json
 * 3. Default (pass through to fetch adapter's mapping)
 */

import { getFreeCodeConfig } from '../freeCodeConfig.js'
import { getAPIProvider } from './providers.js'
import { mapClaudeModelToCopilot } from '../../services/api/copilot-fetch-adapter.js'

export type ModelRole =
  | 'main'
  | 'plan'
  | 'explore'
  | 'small_fast'
  | 'review'
  | 'skill'
  | 'advisor'
  | 'permission_check'
  | string

/**
 * Detect which Claude model family a model belongs to.
 */
export function detectModelFamily(
  model: string,
): 'opus' | 'sonnet' | 'haiku' | null {
  const lower = model.toLowerCase()
  if (lower.includes('opus')) return 'opus'
  if (lower.includes('sonnet')) return 'sonnet'
  if (lower.includes('haiku')) return 'haiku'
  return null
}

/**
 * Resolve the actual model to use for a given context.
 *
 * @param role - The role/context of the query (main, plan, explore, etc.)
 * @param defaultModel - The model the system would normally use
 * @returns The resolved model ID to use
 */
export function resolveModel(role: ModelRole, defaultModel: string): string {
  const config = getFreeCodeConfig()
  const provider = getAPIProvider()

  // 1. Check per-skill override
  if (role !== 'main' && config.skillModelMap?.[role]) {
    return config.skillModelMap[role]
  }

  // 2. Check per-provider model family mapping
  const family = detectModelFamily(defaultModel)
  if (family && config.providerModelMap?.[provider]?.[family]) {
    return config.providerModelMap[provider]![family]!
  }

  // 3. Provider-specific defaults
  if (provider === 'copilot') {
    return mapClaudeModelToCopilot(defaultModel)
  }

  // 4. Default: pass through
  return defaultModel
}

/**
 * Get the display name for the model being used by a provider.
 * When on Copilot, returns the Copilot model name (e.g. "GPT-4.1")
 * instead of the Claude model name (e.g. "glm-5.1").
 */
export function getDisplayModelName(claudeModel: string): string {
  const provider = getAPIProvider()
  if (provider !== 'copilot') return claudeModel

  const resolved = resolveModel('main', claudeModel)
  return resolved
}
