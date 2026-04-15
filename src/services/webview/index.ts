/**
 * WebView — Public API
 *
 * Re-exports the webview server functions for use by REPL and bootstrap code.
 */

export {
  startWebViewServer,
  stopWebViewServer,
  getServerUrl,
  getTunnelUrl,
  setInjectMessageCallback,
  setAbortQueryCallback,
  setStateProvider,
  broadcast,
  // Action providers (registered from REPL.tsx)
  setCommandListProvider,
  setModelListProvider,
  setProviderInfoProvider,
  setSetModelHandler,
  setSetProviderHandler,
  setConfigGetProvider,
  setConfigSetHandler,
  setSkillListProvider,
} from './server.js'
export { stopCloudflareTunnel } from './tunnel.js'
