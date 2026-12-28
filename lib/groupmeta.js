// In-memory group metadata cache (60s TTL) so protection checks and
// group commands do not hit WhatsApp for metadata on every message.

const TTL_MS = 60 * 1000;
const cache = new Map(); // `${botId}:${groupJid}` -> { meta, at, promise }
const MAX_ENTRIES = 500; // memory cap: oldest group metadata is dropped first

const keyOf = (sock, jid) => `${String(sock?.user?.id || '').replace(/:\d+@/, '@')}:${jid}`;

export async function getGroupMetadata(sock, jid, { force = false } = {}) {
  const key = keyOf(sock, jid);
  // Prune expired entries + cap size so a long-running bot in many
  // groups cannot grow this cache without bound.
  if (cache.size > MAX_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of cache) if (!v.promise && now - v.at >= TTL_MS) cache.delete(k);
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  }
  const hit = cache.get(key);
  if (!force && hit?.promise) return hit.promise; // share in-flight fetch
  if (!force && hit && Date.now() - hit.at < TTL_MS) return hit.meta;
  const promise = (async () => {
    const meta = await sock.groupMetadata(jid);
    cache.set(key, { meta, at: Date.now(), promise: null });
    return meta;
  })();
  // Share one in-flight fetch between concurrent callers; drop on error.
  cache.set(key, { meta: hit?.meta || null, at: hit?.at || 0, promise });
  try {
    return await promise;
  } catch (e) {
    if (cache.get(key)?.promise === promise) cache.delete(key);
    throw e;
  }
}

export function invalidateGroupMetadata(sock, jid) {
  cache.delete(keyOf(sock, jid));
}
