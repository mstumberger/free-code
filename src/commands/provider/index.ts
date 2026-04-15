import type { Command } from '../../commands.js'
import {
  getAPIProvider,
  getProviderDisplayName,
} from '../../utils/model/providers.js'

export default {
  type: 'local-jsx',
  name: 'provider',
  get description() {
    return `Switch AI provider (currently ${getProviderDisplayName()})`
  },
  load: () => import('./provider.js'),
} satisfies Command
