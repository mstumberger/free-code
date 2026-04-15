import type { AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS } from '../../services/analytics/index.js'
import { getFreeCodeConfig, saveFreeCodeConfig } from '../freeCodeConfig.js'
import { isEnvTruthy } from '../envUtils.js'

export type APIProvider = 'firstParty' | 'bedrock' | 'vertex' | 'foundry' | 'openai' | 'copilot'

export function getAPIProvider(): APIProvider {
  // 1. Check env vars (highest priority — backward compatible)
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_BEDROCK)) return 'bedrock'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_VERTEX)) return 'vertex'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_FOUNDRY)) return 'foundry'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_OPENAI)) return 'openai'
  if (isEnvTruthy(process.env.CLAUDE_CODE_USE_COPILOT)) return 'copilot'

  // 2. Fallback to persisted provider choice from ~/.free-code.json
  const persisted = getFreeCodeConfig().activeProvider
  if (persisted) return persisted

  // 3. Default
  return 'firstParty'
}

export function getAPIProviderForStatsig(): AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS {
  return getAPIProvider() as AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS
}

/**
 * Check if ANTHROPIC_BASE_URL is a first-party Anthropic API URL.
 * Returns true if not set (default API) or points to api.anthropic.com
 * (or api-staging.anthropic.com for ant users).
 */
export function isFirstPartyAnthropicBaseUrl(): boolean {
  const baseUrl = process.env.ANTHROPIC_BASE_URL
  if (!baseUrl) {
    return true
  }
  try {
    const host = new URL(baseUrl).host
    const allowedHosts = ['api.anthropic.com']
    if (process.env.USER_TYPE === 'ant') {
      allowedHosts.push('api-staging.anthropic.com')
    }
    return allowedHosts.includes(host)
  } catch {
    return false
  }
}

// ── Provider Display ──────────────────────────────────────────────────────────

export function getProviderDisplayName(provider?: APIProvider): string {
  const p = provider ?? getAPIProvider()
  switch (p) {
    case 'firstParty':
      return 'Anthropic'
    case 'copilot':
      return 'GitHub Copilot'
    case 'openai':
      return 'OpenAI'
    case 'bedrock':
      return 'Amazon Bedrock'
    case 'vertex':
      return 'Google Vertex AI'
    case 'foundry':
      return 'Microsoft Foundry'
  }
}

// ── Provider Switching ────────────────────────────────────────────────────────

export interface ProviderInfo {
  provider: APIProvider
  label: string
  description: string
  /** Has credentials/tokens stored */
  isConfigured: boolean
  /** Currently active provider */
  isActive: boolean
}

export function getAvailableProviders(): ProviderInfo[] {
  // Lazy-import to avoid circular deps
  const {
    hasAnthropicApiKeyAuth,
    isClaudeAISubscriber,
    hasCopilotTokens,
    hasCodexTokens,
  } = require('../auth.js') as typeof import('../auth.js')

  const active = getAPIProvider()

  return [
    {
      provider: 'firstParty',
      label: 'Anthropic',
      description: 'Claude API / Claude subscription',
      isConfigured: isClaudeAISubscriber() || hasAnthropicApiKeyAuth(),
      isActive: active === 'firstParty',
    },
    {
      provider: 'copilot',
      label: 'GitHub Copilot',
      description: 'Copilot Individual/Business/Enterprise',
      isConfigured: hasCopilotTokens(),
      isActive: active === 'copilot',
    },
    {
      provider: 'openai',
      label: 'OpenAI Codex',
      description: 'ChatGPT Plus/Pro subscription',
      isConfigured: hasCodexTokens(),
      isActive: active === 'openai',
    },
    {
      provider: 'bedrock',
      label: 'Amazon Bedrock',
      description: 'AWS Bedrock',
      isConfigured: isEnvTruthy(process.env.CLAUDE_CODE_USE_BEDROCK),
      isActive: active === 'bedrock',
    },
    {
      provider: 'vertex',
      label: 'Google Vertex AI',
      description: 'GCP Vertex AI',
      isConfigured: isEnvTruthy(process.env.CLAUDE_CODE_USE_VERTEX),
      isActive: active === 'vertex',
    },
    {
      provider: 'foundry',
      label: 'Microsoft Foundry',
      description: 'Azure Foundry',
      isConfigured: isEnvTruthy(process.env.CLAUDE_CODE_USE_FOUNDRY),
      isActive: active === 'foundry',
    },
  ]
}

/**
 * Switch the active provider at runtime.
 *
 * 1. Clears all provider env vars
 * 2. Sets the chosen one via process.env
 * 3. Persists to ~/.free-code.json for next startup
 */
export function switchProvider(provider: APIProvider): void {
  // Clear all provider env vars
  delete process.env.CLAUDE_CODE_USE_BEDROCK
  delete process.env.CLAUDE_CODE_USE_VERTEX
  delete process.env.CLAUDE_CODE_USE_FOUNDRY
  delete process.env.CLAUDE_CODE_USE_OPENAI
  delete process.env.CLAUDE_CODE_USE_COPILOT

  // Set the selected provider
  switch (provider) {
    case 'bedrock':
      process.env.CLAUDE_CODE_USE_BEDROCK = '1'
      break
    case 'vertex':
      process.env.CLAUDE_CODE_USE_VERTEX = '1'
      break
    case 'foundry':
      process.env.CLAUDE_CODE_USE_FOUNDRY = '1'
      break
    case 'openai':
      process.env.CLAUDE_CODE_USE_OPENAI = '1'
      break
    case 'copilot':
      process.env.CLAUDE_CODE_USE_COPILOT = '1'
      break
    case 'firstParty':
      // No env var needed — default
      break
  }

  // Persist choice
  saveFreeCodeConfig((cfg) => ({
    ...cfg,
    activeProvider: provider,
  }))
}
