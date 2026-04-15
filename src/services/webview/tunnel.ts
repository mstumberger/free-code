/**
 * Cloudflare Tunnel Integration
 *
 * Optionally starts a cloudflared quick tunnel to expose the
 * webview server via a public HTTPS URL. Requires cloudflared
 * to be installed on the system.
 */

import { spawn, type Subprocess } from 'bun'

let tunnelProcess: Subprocess | null = null

/**
 * Start a Cloudflare quick tunnel.
 * Returns the public URL, or null if cloudflared is not available.
 */
export async function startCloudflareTunnel(port: number): Promise<string | null> {
  // Check if cloudflared is available
  try {
    const check = Bun.spawnSync(['cloudflared', '--version'], {
      stdout: 'pipe',
      stderr: 'pipe',
    })
    if (check.exitCode !== 0) {
      console.error('[WebView] cloudflared not found, skipping tunnel')
      return null
    }
  } catch {
    console.error('[WebView] cloudflared not found, skipping tunnel')
    return null
  }

  return new Promise((resolve) => {
    try {
      tunnelProcess = spawn({
        cmd: ['cloudflared', 'tunnel', '--url', `http://localhost:${port}`],
        stdout: 'pipe',
        stderr: 'pipe',
      })

      const reader = tunnelProcess.stderr.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let resolved = false
      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true
          resolve(null)
        }
      }, 30000) // 30s timeout to find the URL

      // Read stderr for the tunnel URL
      ;(async () => {
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })

            // Look for the URL in cloudflared output
            const urlMatch = buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
            if (urlMatch && !resolved) {
              resolved = true
              clearTimeout(timeout)
              resolve(urlMatch[0])
            }
          }
        } catch {
          if (!resolved) resolve(null)
        }
      })()
    } catch (err) {
      console.error(`[WebView] Tunnel failed: ${err}`)
      resolve(null)
    }
  })
}

/**
 * Stop the Cloudflare tunnel subprocess.
 */
export function stopCloudflareTunnel(): void {
  if (tunnelProcess) {
    tunnelProcess.kill()
    tunnelProcess = null
  }
}
