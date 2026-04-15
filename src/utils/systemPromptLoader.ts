/**
 * System Prompt Loader
 *
 * Reads a custom system prompt from a file and returns it in the format
 * expected by QueryEngine's customSystemPrompt / appendSystemPrompt props.
 *
 * Modes:
 * - 'append': adds the file content to the END of the default prompt
 * - 'replace': fully replaces the default prompt with the file content
 */

import { existsSync, readFileSync } from 'fs'
import {
  getSystemPromptConfig,
  type SystemPromptMode,
} from './freeCodeConfig.js'

export interface CustomSystemPromptResult {
  customSystemPrompt?: string
  appendSystemPrompt?: string
}

/**
 * Load the custom system prompt from the configured file.
 * Returns empty object if no file exists or file is empty.
 */
export function loadCustomSystemPrompt(): CustomSystemPromptResult {
  const config = getSystemPromptConfig()

  if (!existsSync(config.filePath)) {
    return {}
  }

  try {
    const content = readFileSync(config.filePath, 'utf-8').trim()
    if (!content) return {}

    return applyMode(content, config.mode)
  } catch {
    return {}
  }
}

function applyMode(
  content: string,
  mode: SystemPromptMode,
): CustomSystemPromptResult {
  switch (mode) {
    case 'replace':
      return { customSystemPrompt: content }
    case 'append':
    default:
      return { appendSystemPrompt: content }
  }
}
