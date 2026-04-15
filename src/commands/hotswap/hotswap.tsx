import chalk from 'chalk'
import { switchProvider, getAvailableProviders, getProviderDisplayName, type APIProvider } from '../../utils/model/providers.js'
import { getMainLoopModel, renderModelName } from '../../utils/model/model.js'
import { getFreeCodeConfig, saveFreeCodeConfig } from '../../utils/freeCodeConfig.js'
import type { LocalJSXCommandCall } from '../../types/command.js'

const PROVIDER_ALIASES: Record<string, APIProvider> = {
  anthropic: 'firstParty',
  claude: 'firstParty',
  ai: 'firstParty',
  copilot: 'copilot',
  github: 'copilot',
  gh: 'copilot',
  openai: 'openai',
  oai: 'openai',
  codex: 'openai',
  bedrock: 'bedrock',
  aws: 'bedrock',
  vertex: 'vertex',
  gcp: 'vertex',
  foundry: 'foundry',
  azure: 'foundry',
}

export const call: LocalJSXCommandCall = async (onDone, _context, args) => {
  const trimmed = args?.trim()

  if (!trimmed) {
    // Show quick reference
    const providers = getAvailableProviders()
    const lines = [
      '',
      chalk.bold('🔥 Hotswap — Quick Reference'),
      chalk.dim('Usage: /hs <provider>:<model>  or  /hs <provider>'),
      '',
      chalk.bold('Providers:'),
      ...providers.map(p => {
        const status = p.isActive ? chalk.green('● active') : p.isConfigured ? chalk.yellow('○ ready') : chalk.dim('○ not configured')
        const aliases = Object.entries(PROVIDER_ALIASES)
          .filter(([, v]) => v === p.provider)
          .map(([k]) => k)
        return `  ${chalk.bold(p.label)} (${chalk.dim(aliases.join(', '))}) — ${status}`
      }),
      '',
      chalk.bold('Examples:'),
      `  ${chalk.cyan('/hs copilot:gpt-4.1')}      Switch to Copilot with GPT-4.1`,
      `  ${chalk.cyan('/hs claude:opus')}           Switch to Anthropic with Opus`,
      `  ${chalk.cyan('/hs gh')}                    Switch to GitHub Copilot (default model)`,
      `  ${chalk.cyan('/hs aws:claude-sonnet-4-6')} Switch to Bedrock with Sonnet`,
      '',
      `Current: ${chalk.bold.green(getProviderDisplayName())} / ${chalk.bold.yellow(renderModelName(getMainLoopModel()))}`,
      '',
    ]
    onDone(lines.join('\n'), { display: 'system' })
    return
  }

  // Parse provider:model format
  const colonIdx = trimmed.indexOf(':')
  let providerStr: string
  let modelStr: string | undefined

  if (colonIdx >= 0) {
    providerStr = trimmed.slice(0, colonIdx).toLowerCase()
    modelStr = trimmed.slice(colonIdx + 1)
  } else {
    providerStr = trimmed.toLowerCase()
  }

  const provider = PROVIDER_ALIASES[providerStr]
  if (!provider) {
    onDone(
      `Unknown provider "${providerStr}". Try: ${Object.keys(PROVIDER_ALIASES).join(', ')}`,
      { display: 'system' },
    )
    return
  }

  // Switch provider
  switchProvider(provider)

  // Set model if specified
  if (modelStr) {
    // Handle shorthand model names
    const modelAliases: Record<string, string> = {
      opus: 'claude-opus-4-6',
      sonnet: 'claude-sonnet-4-6',
      haiku: 'claude-haiku-4-5',
    }
    const resolvedModel = modelAliases[modelStr.toLowerCase()] || modelStr
    process.env.ANTHROPIC_MODEL = resolvedModel
  }

  const newProvider = getProviderDisplayName(provider)
  const newModel = modelStr || 'default'

  onDone(
    `${chalk.bold('🔥 Hotswapped!')} → ${chalk.bold.green(newProvider)}${modelStr ? ` / ${chalk.bold.yellow(newModel)}` : ''}`,
    { display: 'system' },
  )
}
