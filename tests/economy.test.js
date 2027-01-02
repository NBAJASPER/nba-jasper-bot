import test from 'node:test';
import assert from 'node:assert/strict';
import { createBeg, settleBeg, declineBeg, begState } from '../lib/beg.js';
import { allCommands } from '../commands/index.js';
import { defaultSettings, withSettings } from '../lib/settings.js';

const A = '2348011111111@s.whatsapp.net';
const B = '2348022222222@s.whatsapp.net';
const C = '2348033333333@s.whatsapp.net';
const CHAT = '123@g.us';
const ecoOf = (s) => (jid) => (s.economy[jid] ||= { balance: 0, inventory: [] });

test('beg: no stranger coins, only target gives, partial + atomic', () => {
  const s = defaultSettings();
  ecoOf(s)(B).balance = 300;
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: B, amount: 100, reason: 'shop' }).ok, true);
  // A third person cannot settle it.
  assert.equal(settleBeg(s, ecoOf(s), CHAT, C, null).ok, false);
  assert.equal(ecoOf(s)(A).balance, 0);
  const res = settleBeg(s, ecoOf(s), CHAT, B, 40);
  assert.equal(res.ok, true);
  assert.equal(ecoOf(s)(B).balance, 260);
  assert.equal(ecoOf(s)(A).balance, 40);
  // Request closed after giving.
  assert.equal(settleBeg(s, ecoOf(s), CHAT, B, null).ok, false);
});

test('beg: limits, optout, block, decline, expiry', () => {
  const s = defaultSettings();
  const now = Date.now();
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: B, amount: 50 }, now).ok, true);
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: C, amount: 50 }, now).error, 'pending');
  assert.ok(declineBeg(s, CHAT, B, now));
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: B, amount: 50 }, now).error, 'same-target');
  begState(s).optout[C] = true;
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: C, amount: 50 }, now).error, 'optout');
  delete begState(s).optout[C];
  (begState(s).blocked[C] ||= {})[A] = true;
  assert.equal(createBeg(s, { chat: CHAT, requester: A, target: C, amount: 50 }, now).error, 'blocked');
  // Expiry: request older than 30 minutes cannot be settled.
  const s2 = defaultSettings();
  ecoOf(s2)(B).balance = 500;
  createBeg(s2, { chat: CHAT, requester: A, target: B, amount: 100 }, now);
  assert.equal(settleBeg(s2, ecoOf(s2), CHAT, B, null, now + 31 * 60000).ok, false);
  assert.equal(ecoOf(s2)(A).balance, 0);
});

test('economy audit: filler removed, real commands present, count honest', () => {
  const names = allCommands.map((c) => c.name);
  for (const gone of ['monthly', 'mine', 'hunt', 'rob']) assert.ok(!names.includes(gone), gone);
  for (const kept of ['beg', 'give', 'decline', 'begoff', 'begon', 'begblock', 'duel', 'acceptduel', 'declineduel', 'fish', 'gamble', 'weekly', 'daily', 'transfer']) {
    assert.ok(names.includes(kept), kept);
  }
  assert.equal(new Set(names).size, names.length);
  const aliases = allCommands.flatMap((c) => c.aliases || []);
  assert.ok(!aliases.includes('give'), 'give must not alias transfer');
});

function runCmd(name, settings, over = {}) {
  const cmd = allCommands.find((c) => c.name === name);
  const replies = [];
  const ctx = {
    sender: A, jid: CHAT, isGroup: true, isOwner: false, args: [], text: '', prefix: '.',
    settings, msg: { message: { extendedTextMessage: { contextInfo: { mentionedJid: [B] } } } },
    reply: async (t) => { replies.push(String(t)); return t; },
    ...over,
  };
  return withSettings(settings, () => {}, async () => { await cmd.run(ctx); return replies.join('\n'); });
}

test('commands: .beg alone usage no coins; .daily choices; gamble cap', async () => {
  const s = defaultSettings();
  s.economy[A] = { balance: 100, inventory: [] };
  const usage = await runCmd('beg', s, { msg: { message: {} } });
  assert.match(usage, /Beg a real person/);
  assert.equal(s.economy[A].balance, 100);
  assert.match(await runCmd('daily', s), /choose one/);
  assert.equal(s.economy[A].balance, 100);
  assert.match(await runCmd('daily', s, { args: ['safe'], text: 'safe' }), /\+100/);
  assert.equal(s.economy[A].balance, 200);
  // Gamble cap: 25% of 200 = 50, so 100 is refused.
  assert.match(await runCmd('gamble', s, { args: ['100'], text: '100' }), /cap is \*50/);
  assert.equal(s.economy[A].balance, 200);
  // Fish needs a choice and bait.
  assert.match(await runCmd('fish', s), /choose/);
});
