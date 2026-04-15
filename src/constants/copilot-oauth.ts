/**
 * GitHub Copilot OAuth constants.
 *
 * Uses GitHub's device code flow (the same one VS Code's Copilot extension uses)
 * to obtain a GitHub OAuth token, then exchanges it for a short-lived Copilot API token.
 *
 * The Copilot API (api.githubcopilot.com) speaks OpenAI-compatible chat completions format.
 * Access is included in Copilot Individual (free), Business, and Enterprise subscriptions.
 */

/**
 * GitHub OAuth client ID for the Copilot VS Code extension.
 * Well-known value used by many open-source Copilot integrations.
 */
export const COPILOT_CLIENT_ID = '01ab8ac9400c4e429b23'

/** GitHub device code endpoint — starts the device flow */
export const COPILOT_DEVICE_CODE_URL =
  'https://github.com/login/device/code'

/** GitHub token exchange endpoint — polls until user authorizes */
export const COPILOT_TOKEN_URL =
  'https://github.com/login/oauth/access_token'

/** URL the user visits to enter the device code */
export const COPILOT_DEVICE_VERIFY_URL = 'https://github.com/login/device'

/**
 * Copilot internal API token exchange.
 * Exchanges a GitHub OAuth token for a short-lived Copilot API token (~30 min).
 * NOTE: This is api.github.com, NOT api.githubcopilot.com
 */
export const COPILOT_API_TOKEN_URL =
  'https://api.github.com/copilot_internal/v2/token'

/** Copilot chat completions endpoint (OpenAI-compatible format) */
export const COPILOT_CHAT_URL =
  'https://api.githubcopilot.com/chat/completions'

/** Copilot models listing endpoint */
export const COPILOT_MODELS_URL = 'https://api.githubcopilot.com/models'

/** Provider identifier for config storage */
export const COPILOT_PROVIDER_ID = 'github-copilot' as const

/** Polling interval (seconds) for device code authorization */
export const COPILOT_POLL_INTERVAL_S = 5
