// Logout (401 loggedOut) recovery helpers.
//
// When WhatsApp unlinks a device, the auth credentials are dead forever —
// no reconnect can revive them, the user must pair again with a fresh
// code. But everything else about the user must survive: the GitHub
// registry link, per-instance settings (premium, member rank/tenure,
// group settings, economy...) and order data. So recovery clears ONLY
// the dead auth folder and marks the session `logged_out`, ready for a
// one-click re-pair that generates a fresh code for the same number.

import fs from 'node:fs';
import path from 'node:path';

export const LOGGED_OUT = 'logged_out';

/** True only for the 401 loggedOut disconnect (device unlinked). */
export function isLoggedOutDisconnect(code) {
  return code === 401;
}

/**
 * Delete only the dead WhatsApp auth credentials in `authDir`.
 * Settings/premium/rank data live outside this folder and are untouched.
 * Returns the number of entries removed.
 */
export function clearAuthDir(authDir) {
  let removed = 0;
  try {
    for (const name of fs.readdirSync(authDir)) {
      fs.rmSync(path.join(authDir, name), { recursive: true, force: true });
      removed += 1;
    }
  } catch { /* auth dir may not exist yet */ }
  return removed;
}

/**
 * Notify the owner that a bot was logged out, via an optional webhook.
 * Set LOGOUT_WEBHOOK_URL in the environment (any endpoint that accepts a
 * JSON POST — Discord/Slack/Telegram bridge, n8n, your own server...).
 * Fire-and-forget with a timeout: a broken webhook must never break the
 * pairing server. The URL itself is never logged (it may contain a token).
 */
export async function notifyLogoutWebhook({
  url = process.env.LOGOUT_WEBHOOK_URL || '',
  number = '',
  github = null,
  loggedOutAt = new Date().toISOString(),
  repairUrl = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
  log = console.log,
} = {}) {
  if (!url || typeof fetchImpl !== 'function') return { sent: false, reason: 'not_configured' };
  const payload = {
    event: 'bot_logged_out',
    status: LOGGED_OUT,
    number,
    github,
    loggedOutAt,
    repairUrl: repairUrl || undefined,
    message: `NBA JASPER BOT for ${number} was logged out by WhatsApp. ` +
      'Settings, premium and rank data are kept — open the dashboard and tap Re-pair to get a fresh pairing code.',
  };
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      log(`⚠️ Logout webhook for ${String(number).slice(-4)} answered HTTP ${res.status}.`);
      return { sent: false, reason: `http_${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    log(`⚠️ Logout webhook for ${String(number).slice(-4)} failed (${e?.message || e}).`);
    return { sent: false, reason: 'error' };
  }
}
