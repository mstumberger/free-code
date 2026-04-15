/**
 * GitHub Copilot OAuth client using the device code flow.
 *
 * This module handles:
 * 1. GitHub device code flow → GitHub OAuth token
 * 2. GitHub token → Copilot API token exchange (short-lived, ~30 min)
 * 3. Token refresh (re-exchange GitHub token for new Copilot API token)
 *
 * The device code flow is the standard approach for CLI tools authenticating
 * with GitHub — no local server or redirect URI needed.
 */

import { logEvent } from 'src/services/analytics/index.js'
import {
  COPILOT_API_TOKEN_URL,
  COPILOT_CLIENT_ID,
  COPILOT_DEVICE_CODE_URL,
  COPILOT_DEVICE_VERIFY_URL,
  COPILOT_POLL_INTERVAL_S,
  COPILOT_TOKEN_URL,
} from '../../constants/copilot-oauth.js'
import { openBrowser } from '../../utils/browser.js'
import { logError } from '../../utils/log.js'

// ── Debug logging helper ────────────────────────────────────────────────────

function debugLog(msg: string) {
  const line = `[COPILOT-AUTH-DEBUG] ${new Date().toISOString()} ${msg}\n`
  // Write to a dedicated file so it's guaranteed captured
  try {
    const fs = require('fs')
    fs.appendFileSync('/tmp/copilot-auth-debug.log', line)
  } catch {}
  // Also try stderr
  try { process.stderr.write(line) } catch {}
}

// ── Types ────────────────────────────────────────────────────────────────────

export type CopilotTokens = {
  /** GitHub OAuth token (long-lived, used to get Copilot API tokens) */
  githubToken: string
  /** Short-lived Copilot API token (~30 min) */
  apiToken: string
  /** Absolute epoch timestamp (ms) when the API token expires */
  expiresAt: number
}

type DeviceCodeResponse = {
  device_code: string
  user_code: string
  verification_uri: string
  interval: number
}

type TokenResponse =
  | { access_token: string; token_type: string; error?: never }
  | { error: 'authorization_pending' | 'slow_down' }
  | { error: 'expired_token'; error_description: string }
  | { error: string; error_description?: string }

type CopilotApiTokenResponse = {
  token: string
  expires_at: number
}

// ── Step 1: Device code ──────────────────────────────────────────────────────

async function requestDeviceCode(): Promise<DeviceCodeResponse> {
  const response = await fetch(COPILOT_DEVICE_CODE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      client_id: COPILOT_CLIENT_ID,
      scope: '',
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(
      `GitHub device code request failed (${response.status}): ${text}`,
    )
  }

  const data = (await response.json()) as DeviceCodeResponse
  if (!data.device_code || !data.user_code || !data.verification_uri) {
    throw new Error('Invalid device code response from GitHub')
  }

  return data
}

// ── Step 2: Poll for token ───────────────────────────────────────────────────

async function pollForToken(
  deviceCode: string,
  intervalS: number,
  onWaiting?: (userCode: string, verifyUrl: string) => void,
): Promise<string> {
  // Show the code to the user at least once
  // (The caller will have already shown it, but we keep this for robustness)

  const maxAttempts = 60 // 5 minutes max (60 * 5s)
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise(resolve => setTimeout(resolve, intervalS * 1000))

    const response = await fetch(COPILOT_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: COPILOT_CLIENT_ID,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
    })

    const data = (await response.json()) as TokenResponse

    if ('access_token' in data && data.access_token) {
      debugLog(`Got GitHub access token (length=${data.access_token.length}, prefix=${data.access_token.slice(0, 8)}...)`)
      return data.access_token
    }

    if ('error' in data) {
      if (data.error === 'authorization_pending') {
        // User hasn't entered the code yet, keep polling
        continue
      }
      if (data.error === 'slow_down') {
        // Back off
        await new Promise(resolve => setTimeout(resolve, 5000))
        continue
      }
      if (data.error === 'expired_token') {
        throw new Error(
          'Device code expired. Please try the login flow again.',
        )
      }
      throw new Error(
        `GitHub auth error: ${data.error} — ${data.error_description ?? 'unknown'}`,
      )
    }
  }

  throw new Error('Timed out waiting for GitHub authorization.')
}

// ── Step 3: Exchange GitHub token → Copilot API token ────────────────────────

export async function exchangeCopilotApiToken(
  githubToken: string,
): Promise<CopilotTokens> {
  debugLog(`Exchanging GitHub token for Copilot API token...`)
  debugLog(`Endpoint: ${COPILOT_API_TOKEN_URL}`)
  debugLog(`GitHub token prefix: ${githubToken.slice(0, 8)}...`)
  debugLog(`GitHub token length: ${githubToken.length}`)

  const requestHeaders: Record<string, string> = {
    Authorization: `token ${githubToken}`,
    Accept: 'application/json',
    'Editor-Version': 'vscode/1.95.0',
    'Editor-Plugin-Version': 'copilot/1.0.0',
    'User-Agent': 'GitHubCopilotChat/1.0.0',
  }
  debugLog(`Request headers: ${JSON.stringify(Object.keys(requestHeaders))}`)

  const response = await fetch(COPILOT_API_TOKEN_URL, {
    method: 'GET',
    headers: requestHeaders,
  })

  debugLog(`Response status: ${response.status} ${response.statusText}`)
  debugLog(`Response headers:`)
  response.headers.forEach((v, k) => {
    debugLog(`  ${k}: ${v}`)
  })

  const responseText = await response.text()
  debugLog(`Response body (first 500 chars): ${responseText.slice(0, 500)}`)

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        'GitHub token is not authorized for Copilot. Make sure you have an active Copilot subscription.',
      )
    }
    throw new Error(
      `Copilot API token exchange failed (${response.status}): ${responseText}`,
    )
  }

  const data = JSON.parse(responseText) as CopilotApiTokenResponse
  if (!data.token || !data.expires_at) {
    debugLog(`Parsed response keys: ${JSON.stringify(Object.keys(data))}`)
    throw new Error('Invalid Copilot API token response')
  }

  return {
    githubToken,
    apiToken: data.token,
    expiresAt: data.expires_at * 1000, // Convert seconds → ms
  }
}

// ── Refresh (re-exchange GitHub token for new API token) ─────────────────────

/**
 * Refreshes the Copilot API token by re-exchanging the stored GitHub OAuth token.
 * The GitHub token itself is long-lived; only the Copilot API token expires (~30 min).
 */
export async function refreshCopilotApiToken(
  githubToken: string,
): Promise<CopilotTokens> {
  return exchangeCopilotApiToken(githubToken)
}

// ── Full OAuth Flow ───────────────────────────────────────────────────────────

/**
 * Runs the complete GitHub Copilot device code OAuth flow:
 * 1. Requests a device code from GitHub
 * 2. Opens the browser for the user to authorize
 * 3. Polls until the user enters the code
 * 4. Exchanges the GitHub token for a Copilot API token
 *
 * @param onUrlReady - Called with the verification URL and user code so the UI can display it
 */
export async function runCopilotOAuthFlow(
  onUrlReady: (url: string, userCode: string) => Promise<void>,
): Promise<CopilotTokens> {
  logEvent('tengu_oauth_copilot_flow_start', {})

  try {
    // Step 1: Get device code
    const deviceCode = await requestDeviceCode()

    // Step 2: Show code to user and open browser
    await onUrlReady(deviceCode.verification_uri, deviceCode.user_code)
    await openBrowser(deviceCode.verification_uri)

    // Step 3: Poll for GitHub OAuth token
    logEvent('tengu_oauth_copilot_polling', {})
    const githubToken = await pollForToken(
      deviceCode.device_code,
      deviceCode.interval || COPILOT_POLL_INTERVAL_S,
    )

    // Step 4: Exchange for Copilot API token
    logEvent('tengu_oauth_copilot_exchanging', {})
    const tokens = await exchangeCopilotApiToken(githubToken)

    logEvent('tengu_oauth_copilot_success', {})
    return tokens
  } catch (err) {
    logEvent('tengu_oauth_copilot_error', {})
    throw err
  }
}
