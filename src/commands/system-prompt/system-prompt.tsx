/**
 * /system-prompt command — manage custom system prompts.
 *
 * Subcommands:
 *   /system-prompt          Show current config and file preview
 *   /system-prompt edit     Open prompt file in $EDITOR
 *   /system-prompt mode     Toggle between 'append' and 'replace'
 *   /system-prompt path     Show the prompt file path
 *   /system-prompt reset    Remove custom prompt config
 */

import * as React from 'react'
import chalk from 'chalk'
import { Box, Text } from '../../ink.js'
import { spawnSync } from 'child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { dirname } from 'path'
import {
  getFreeCodeConfig,
  getSystemPromptConfig,
  getSystemPromptFilePath,
  saveFreeCodeConfig,
  type SystemPromptMode,
} from '../../utils/freeCodeConfig.js'
import type { LocalJSXCommandCall } from '../../types/command.js'

const PREVIEW_LINES = 10

export const call: LocalJSXCommandCall = async (onDone, _context, args) => {
  const trimmed = args?.trim()

  // /system-prompt edit
  if (trimmed === 'edit') {
    return editPrompt(onDone)
  }

  // /system-prompt mode <replace|append>
  if (trimmed?.startsWith('mode')) {
    const modeArg = trimmed.slice(4).trim().toLowerCase()
    if (modeArg === 'replace' || modeArg === 'append') {
      return setMode(modeArg as SystemPromptMode, onDone)
    }
    onDone(`Usage: /system-prompt mode <replace|append>`, { display: 'system' })
    return
  }

  // /system-prompt path
  if (trimmed === 'path') {
    const config = getSystemPromptConfig()
    onDone(`System prompt file: ${chalk.bold(config.filePath)}`, { display: 'system' })
    return
  }

  // /system-prompt reset
  if (trimmed === 'reset') {
    return resetPrompt(onDone)
  }

  // /system-prompt (no args) — show status
  return showStatus(onDone)
}

// ── Status view ────────────────────────────────────────────────────────────

function showStatus(onDone: (msg: string, opts?: { display: string }) => void) {
  const config = getSystemPromptConfig()
  const fileExists = existsSync(config.filePath)

  let fileContent = ''
  if (fileExists) {
    try {
      fileContent = readFileSync(config.filePath, 'utf-8')
    } catch {
      fileContent = ''
    }
  }

  const lines = fileContent.trim() ? fileContent.trim().split('\n') : []
  const preview = lines.slice(0, PREVIEW_LINES).join('\n')
  const more = lines.length > PREVIEW_LINES ? `\n  ... (${lines.length - PREVIEW_LINES} more lines)` : ''

  const status = [
    `Mode: ${chalk.bold(config.mode)}`,
    `File: ${chalk.bold(config.filePath)} ${fileExists ? chalk.green('(exists)') : chalk.dim('(not created yet)')}`,
    '',
    fileExists && preview
      ? `${chalk.dim('Preview:')}\n${chalk.dim(preview)}${more}`
      : chalk.dim('No custom prompt file yet. Use /system-prompt edit to create one.'),
    '',
    chalk.dim('Commands: /system-prompt edit | /system-prompt mode <replace|append> | /system-prompt reset'),
  ].filter(Boolean).join('\n')

  onDone(status, { display: 'system' })
}

// ── Edit ───────────────────────────────────────────────────────────────────

function editPrompt(onDone: (msg: string, opts?: { display: string }) => void) {
  const filePath = getSystemPromptFilePath()

  // Ensure the file exists
  if (!existsSync(filePath)) {
    const dir = dirname(filePath)
    try {
      mkdirSync(dir, { recursive: true })
    } catch {
      // dir already exists
    }
    writeFileSync(filePath, `# Custom system prompt\n# This is appended to the default prompt (use /system-prompt mode replace to change)\n\n`, 'utf-8')
  }

  const editor = process.env.EDITOR || process.env.VISUAL || 'vi'
  const result = spawnSync(editor, [filePath], {
    stdio: 'inherit',
    shell: true,
  })

  if (result.error) {
    onDone(`Failed to open editor: ${result.error.message}`, { display: 'system' })
    return
  }

  onDone(`Opened ${filePath} in ${editor}`, { display: 'system' })
}

// ── Set mode ───────────────────────────────────────────────────────────────

function setMode(mode: SystemPromptMode, onDone: (msg: string, opts?: { display: string }) => void) {
  saveFreeCodeConfig((cfg) => ({
    ...cfg,
    systemPromptConfig: {
      ...cfg.systemPromptConfig,
      mode,
    },
  }))

  const description = mode === 'replace'
    ? 'fully replaces the default prompt'
    : 'appends to the default prompt'

  onDone(`System prompt mode set to ${chalk.bold(mode)} (${description}). Changes apply on next query.`, { display: 'system' })
}

// ── Reset ──────────────────────────────────────────────────────────────────

function resetPrompt(onDone: (msg: string, opts?: { display: string }) => void) {
  saveFreeCodeConfig((cfg) => {
    const { systemPromptConfig, ...rest } = cfg
    return rest
  })

  onDone('Custom system prompt configuration removed. Using default prompt.', { display: 'system' })
}
