/**
 * /provider command — switch AI provider at runtime.
 *
 * Shows configured providers, lets user pick one, and optionally
 * configure per-provider model mappings.
 */

import * as React from 'react'
import chalk from 'chalk'
import { Box, Text } from '../../ink.js'
import {
  getAvailableProviders,
  getProviderDisplayName,
  switchProvider,
  type ProviderInfo,
} from '../../utils/model/providers.js'
import {
  getFreeCodeConfig,
  saveFreeCodeConfig,
} from '../../utils/freeCodeConfig.js'
import { fetchCopilotModels } from '../../services/api/copilot-fetch-adapter.js'
import type { LocalJSXCommandCall } from '../../types/command.js'
import {
  type OptionWithDescription,
  Select,
} from '../../components/CustomSelect/select.js'

// ── Main entry ────────────────────────────────────────────────────────────

export const call: LocalJSXCommandCall = async (onDone, _context, args) => {
  const trimmed = args?.trim()

  // /provider <name> — direct switch
  if (trimmed) {
    const normalized = trimmed.toLowerCase()
    const mapping: Record<string, string> = {
      anthropic: 'firstParty',
      claude: 'firstParty',
      copilot: 'copilot',
      github: 'copilot',
      openai: 'openai',
      codex: 'openai',
      bedrock: 'bedrock',
      aws: 'bedrock',
      vertex: 'vertex',
      gcp: 'vertex',
      foundry: 'foundry',
      azure: 'foundry',
    }

    const provider = mapping[normalized]
    if (!provider) {
      onDone(
        `Unknown provider "${trimmed}". Available: anthropic, copilot, openai, bedrock, vertex, foundry`,
        { display: 'system' },
      )
      return
    }

    switchProvider(provider as any)
    onDone(
      `Switched to ${chalk.bold(getProviderDisplayName(provider as any))}`,
      { display: 'system' },
    )
    return
  }

  // /provider — interactive picker
  return <ProviderPicker onDone={onDone} />
}

// ── Interactive picker ────────────────────────────────────────────────────

function ProviderPicker({
  onDone,
}: {
  onDone: (msg: string, opts?: { display: string }) => void
}) {
  const providers = getAvailableProviders()
  const configured = providers.filter(p => p.isConfigured)

  if (configured.length === 0) {
    onDone('No providers configured. Use /login first.', { display: 'system' })
    return <></>
  }

  const options: OptionWithDescription[] = configured.map((p) => ({
    label: `${p.isActive ? '● ' : '  '}${p.label}`,
    description: p.description,
    value: p.provider,
  }))

  const handleChange = (value: string) => {
    switchProvider(value as any)

    // Prefetch models and set default model mapping if Copilot
    if (value === 'copilot') {
      void fetchCopilotModels().catch(() => {})
      // Ensure default model mapping exists
      const config = getFreeCodeConfig()
      if (!config.providerModelMap?.copilot) {
        saveFreeCodeConfig((cfg) => ({
          ...cfg,
          providerModelMap: {
            ...cfg.providerModelMap,
            copilot: {
              opus: 'o4-mini',
              sonnet: 'gpt-4.1',
              haiku: 'gpt-4.1-mini',
              ...(cfg.providerModelMap?.copilot ?? {}),
            },
          },
        }))
      }
    }

    onDone(
      `Switched to ${chalk.bold(getProviderDisplayName(value as any))}`,
      { display: 'system' },
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold>Select AI provider:</Text>
      <Select options={options} onChange={handleChange} />
    </Box>
  )
}
