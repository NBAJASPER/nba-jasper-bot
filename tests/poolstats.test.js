import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergePoolStats, fetchPoolStats, _resetPoolCache } from '../lib/poolstats.js';

const pool = {
  ok: true, role: 'coordinator', commands: 403,
  botsPaired: 6, online: 1, totalSessions: 5, servers: 8, configuredServers: 12,
  unreachableServers: 4, capacity: 40, availableSlots: 33,
  pairedThisWeek: 5, pairedToday: 1, pairedThisMonth: 1,
  serverList: [
    { index: -1, url: 'https://nba-jasper-pairing.apps.bot-hosting.cloud', ok: true, botsPaired: 2, online: 0, capacity: 5, availableSlots: 3 },
    { index: 9, url: 'https://nba-jasper-1.onrender.com', ok: true, botsPaired: 1, online: 0, capacity: 5, availableSlots: 4 },
  ],
};
const local = {
  ok: true, local: true, role: 'standalone', commands: 550,
  botsPaired: 2, online: 2, totalSessions: 2, servers: 1,
  capacity: 5, availableSlots: 3, pairedThisWeek: 2, pairedToday: 1, pairedThisMonth: 1,
  guestPairing: true, githubAuth: false,
};

test('pool merge: full pool, no Render double-count, fresh local sessions', () => {
  const m = mergePoolStats(structuredClone(pool), local, 'https://nba-jasper-1.onrender.com/');
  assert.equal(m.servers, 8); // not 9, not 1
  assert.equal(m.configuredServers, 12);
  assert.equal(m.unreachableServers, 4);
  assert.equal(m.capacity, 40);
  assert.equal(m.online, 3); // 1 pool - 0 stale Render + 2 fresh
  assert.equal(m.botsPaired, 7);
  assert.equal(m.availableSlots, 32);
  assert.equal(m.totalSessions, 5); // key absent per-server: aggregate kept, no double-count
  assert.equal(m.pairedThisWeek, 5);
  assert.equal(m.commands, 550);
  assert.equal(m.poolCommands, 403);
  assert.deepEqual(m.versions, [
    { version: 'V3', label: 'Stable', build: 403 },
    { version: 'V4', label: 'New', build: 550 },
  ]);
  assert.equal(m.localSessions.online, 2);
  assert.equal(m.serverList[1].online, 2);
});

test('pool merge: server not in pool is added once', () => {
  const m = mergePoolStats(structuredClone(pool), local, 'https://new-worker.example.com');
  assert.equal(m.servers, 9);
  assert.equal(m.capacity, 45);
  assert.equal(m.online, 3);
});

test('pool fetch: cache, timeout/failure fallback signal, no self-fetch', async () => {
  _resetPoolCache();
  let calls = 0;
  const fetchImpl = async () => { calls++; return { ok: true, json: async () => structuredClone(pool) }; };
  const opts = { selfUrl: 'https://nba-jasper-1.onrender.com', fetchImpl, now: 1000 };
  assert.equal((await fetchPoolStats(local, opts)).servers, 8);
  assert.equal((await fetchPoolStats(local, { ...opts, now: 2000 })).servers, 8);
  assert.equal(calls, 1); // cached
  _resetPoolCache();
  assert.equal(await fetchPoolStats(local, { ...opts, fetchImpl: async () => { throw new Error('down'); } }), null);
  assert.equal(await fetchPoolStats(local, { ...opts, coordinatorUrl: 'https://nba-jasper-1.onrender.com' }), null);
  assert.equal(mergePoolStats({ ok: false }, local, ''), null);
});

test('pairing page: V3 Build 403 and V4 Build 555 cards both present', () => {
  const html = fs.readFileSync(new URL('../pairing/index.html', import.meta.url), 'utf8');
  assert.match(html, /V3 <span>Stable<\/span>[\s\S]*?Build 403/);
  assert.match(html, /V4 <span>New<\/span>[\s\S]*?Build 555/);
  assert.ok(!html.includes('Build 540'));
});
