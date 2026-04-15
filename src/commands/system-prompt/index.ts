import type { Command } from '../../commands.js'
import { getSystemPromptConfig } from '../../utils/freeCodeConfig.js'

export default {
  type: 'local-jsx',
  name: 'system-prompt',
  get description() {
    const config = getSystemPromptConfig()
    return `Manage custom system prompt (mode: ${config.mode})`
  },
  load: () => import('./system-prompt.js'),
} satisfies Command
