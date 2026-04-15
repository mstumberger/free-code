import type { Command } from '../../commands.js'

export default {
  type: 'local-jsx',
  name: 'hotswap',
  description: 'Hot-swap provider and model in one command (e.g. /hs copilot:gpt-4.1)',
  argumentHint: '[provider:model]',
  aliases: ['hs'],
  load: () => import('./hotswap.js'),
} satisfies Command
