// Pool stats for non-coordinator servers (e.g. the Render V4 worker).
//
// A standalone/worker /api/stats used to report only itself ("1 server"),
// which hid the real pairing pool. Now it fetches the coordinator's
// aggregate /api/stats server-side (short timeout, cached) and merges the
// fresh local numbers in without double-counting this server when the
// coordinator already lists it. If the coordinator is unreachable the
// local-only stats are returned unchanged (honest fallback, no invented
// pool numbers).

export const DEFAULT_COORDINATOR_URL = 'https://nba-jasper-pairing.apps.bot-hosting.cloud';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const normalizeUrl = (u) => String(u || '').trim().replace(/\/+$/, '').toLowerCase();

// Totals that are plain sums across servers and can be delta-adjusted.
const SUM_KEYS = [
  'botsPaired', 'online', 'totalSessions', 'capacity', 'availableSlots',
  'pairedThisWeek', 'pairedToday', 'pairedThisMonth',
];

/**
 * Merge fresh local stats into the coordinator pool aggregate.
 * @param {object} pool  coordinator /api/stats payload
 * @param {object} local this server's localStats()
 * @param {string} selfUrl this server's public URL (may be '')
 * @returns {object|null} merged stats, or null if pool payload is unusable
 */
export function mergePoolStats(pool, local, selfUrl) {
  if (!pool || pool.ok !== true || !Number.isFinite(Number(pool.servers))) return null;
  const self = normalizeUrl(selfUrl);
  const list = Array.isArray(pool.serverList) ? pool.serverList.map((s) => ({ ...s })) : [];
  const selfIdx = self ? list.findIndex((s) => normalizeUrl(s.url) === self) : -1;
  const pooledSelf = selfIdx >= 0 ? list[selfIdx] : null;

  const out = { ...pool };
  for (const key of SUM_KEYS) {
    if (pooledSelf && !(key in pooledSelf)) {
      // Coordinator's per-server entry does not carry this key, but its
      // aggregate already includes this server — keep the aggregate
      // instead of adding local on top (would double-count).
      out[key] = num(pool[key]);
    } else {
      // Swap the coordinator's (possibly stale) copy of this server for
      // the fresh local value; add local once if not in the pool at all.
      out[key] = Math.max(0, num(pool[key]) - num(pooledSelf?.[key]) + num(local[key]));
    }
  }
  out.cumulativePaired = out.botsPaired;
  if (pooledSelf) {
    // Already in the pool: server counts stay as the coordinator reported.
    out.servers = num(pool.servers);
    out.configuredServers = num(pool.configuredServers) || out.servers;
    out.unreachableServers = num(pool.unreachableServers);
    list[selfIdx] = { ...pooledSelf, ok: true, ...local, index: pooledSelf.index, url: pooledSelf.url };
  } else {
    out.servers = num(pool.servers) + (local.servers ? 1 : 0);
    out.configuredServers = (num(pool.configuredServers) || num(pool.servers)) + (local.servers ? 1 : 0);
    out.unreachableServers = num(pool.unreachableServers);
    if (local.servers) list.push({ index: list.length, url: selfUrl || 'local', ok: true, ...local });
  }
  return {
    ...out,
    ok: true,
    local: false,
    pool: true,
    role: local.role,
    // This server's own build (V4 = 554) must not be overwritten by the
    // coordinator's V3 count; keep both visible for the version chooser.
    commands: local.commands,
    poolCommands: pool.commands,
    versions: [
      { version: 'V3', label: 'Stable', build: num(pool.commands) || 403 },
      { version: 'V4', label: 'New', build: num(local.commands) },
    ],
    localSessions: { online: num(local.online), totalSessions: num(local.totalSessions), botsPaired: num(local.botsPaired), capacity: num(local.capacity), availableSlots: num(local.availableSlots) },
    guestPairing: local.guestPairing,
    githubAuth: local.githubAuth,
    serverList: list,
    updatedAt: new Date().toISOString(),
  };
}

let cache = { at: 0, pool: null };
export function _resetPoolCache() { cache = { at: 0, pool: null }; }

/**
 * Fetch coordinator aggregate with timeout + cache.
 * Returns merged stats, or null when the coordinator cannot be used
 * (caller then falls back to local-only stats).
 */
export async function fetchPoolStats(local, {
  coordinatorUrl = DEFAULT_COORDINATOR_URL,
  selfUrl = '',
  timeoutMs = 2500,
  cacheMs = 15000,
  fetchImpl = fetch,
  now = Date.now(),
} = {}) {
  const coord = normalizeUrl(coordinatorUrl);
  if (!coord || coord === normalizeUrl(selfUrl)) return null; // never fetch ourselves
  try {
    if (!cache.pool || now - cache.at >= cacheMs) {
      const res = await fetchImpl(`${coord}/api/stats`, {
        headers: { 'x-nba-pool-stats': '1' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return null;
      const pool = await res.json();
      if (!pool || pool.ok !== true) return null;
      cache = { at: now, pool };
    }
    return mergePoolStats(cache.pool, local, selfUrl);
  } catch {
    return null;
  }
}
