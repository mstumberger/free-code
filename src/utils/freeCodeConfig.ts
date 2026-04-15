/**
 * Free Code Edit — fork-specific configuration.
 *
 * Stores provider tokens, model mappings, and preferences in
 * ~/.free-code.json, separate from the upstream ~/.claude.json.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import type { APIProvider } from './model/providers.js'

// ── Types ────────────────────────────────────────────────────────────────────

export interface CopilotModelInfo {
  id: string
  name: string
  provider?: string
  description?: string
}

export type SystemPromptMode = 'replace' | 'append'

export type FreeCodeConfig = {
  /** Persisted provider choice — used when no env var overrides exist */
  activeProvider?: APIProvider

  /** GitHub Copilot OAuth tokens */
  copilotOAuth?: {
    githubToken: string
    apiToken: string
    expiresAt: number
  }

  /** Copilot models cached from api.githubcopilot.com/models */
  copilotModelsCache?: CopilotModelInfo[]
  copilotModelsCacheTime?: number

  /**
   * Per-provider model family mapping.
   * When using a non-Anthropic provider, maps Claude model families to
   * provider-specific model IDs.
   *
   * Example for Copilot:
   * { copilot: { opus: "o4-mini", sonnet: "gpt-4.1", haiku: "gpt-4.1-mini" } }
   */
  providerModelMap?: Partial<
    Record<
      APIProvider,
      {
        opus?: string
        sonnet?: string
        haiku?: string
      }
    >
  >

  /**
   * Per-skill/subagent model overrides.
   * Keys are role names: 'main', 'plan', 'explore', 'small_fast', 'review', etc.
   * Values are model IDs to use for that role.
   *
   * Example: { "plan": "o3-mini", "explore": "gpt-4.1" }
   */
  skillModelMap?: Record<string, string>

  /** Custom system prompt configuration */
  systemPromptConfig?: {
    mode?: SystemPromptMode
    filePath?: string
  }

  /** WebView server configuration */
  webviewConfig?: {
    enabled?: boolean
    port?: number
    tunnel?: boolean
    tunnelUrl?: string
  }

  /** Hotswap presets — saved provider:model combos for quick switching */
  hotswapPresets?: Record<string, { provider: APIProvider; model: string }>

  /** Preflight auto-run: if true, /preflight runs automatically before every commit */
  preflightAutoRun?: boolean

  /** Ghost mode: if true, /ghost runs automatically after every git diff */
  ghostAutoScan?: boolean
}

// ── Config file path ─────────────────────────────────────────────────────────

const CONFIG_FILENAME = '.free-code.json'

function getConfigHomeDir(): string {
  return (
    process.env.CLAUDE_CONFIG_HOME ||
    process.env.XDG_CONFIG_HOME ||
    join(process.env.HOME || '~', '.claude')
  )
}

export function getFreeCodeConfigPath(): string {
  return join(getConfigHomeDir(), CONFIG_FILENAME)
}

// ── Read / Write ─────────────────────────────────────────────────────────────

let cachedConfig: FreeCodeConfig | null = null

export function getFreeCodeConfig(): FreeCodeConfig {
  if (cachedConfig) return cachedConfig

  try {
    const raw = readFileSync(getFreeCodeConfigPath(), 'utf-8')
    cachedConfig = JSON.parse(raw) as FreeCodeConfig
    return cachedConfig
  } catch {
    cachedConfig = {}
    return cachedConfig
  }
}

export function saveFreeCodeConfig(
  updater: (current: FreeCodeConfig) => FreeCodeConfig,
): void {
  const current = getFreeCodeConfig()
  const updated = updater(current)

  const configPath = getFreeCodeConfigPath()
  const dir = join(configPath, '..')

  try {
    mkdirSync(dir, { recursive: true })
  } catch {
    // dir already exists
  }

  writeFileSync(configPath, JSON.stringify(updated, null, 2) + '\n', 'utf-8')
  cachedConfig = updated
}

/** Clear the in-memory cache (useful after external changes). */
export function invalidateFreeCodeConfigCache(): void {
  cachedConfig = null
}

// ── System Prompt Config ────────────────────────────────────────────────────

export interface SystemPromptConfig {
  mode: SystemPromptMode
  filePath: string
}

export function getSystemPromptConfig(): SystemPromptConfig {
  const cfg = getFreeCodeConfig()
  const configHome = process.env.CLAUDE_CONFIG_HOME ||
    process.env.XDG_CONFIG_HOME ||
    join(process.env.HOME || '~', '.claude')
  return {
    mode: cfg.systemPromptConfig?.mode ?? 'append',
    filePath: cfg.systemPromptConfig?.filePath ?? join(configHome, 'system-prompt.md'),
  }
}
