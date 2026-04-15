import type { Command } from '../../commands.js'

export default {
  type: 'local-jsx',
  name: 'benchmark',
  description: 'Benchmark current AI provider speed and session stats',
  load: () => import('./benchmark.js'),
} satisfies Command
