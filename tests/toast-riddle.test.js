import test from 'node:test';
import assert from 'node:assert/strict';
import { registry, allCommands } from '../commands/index.js';
import {
  startToast, handleToastReply, classifyToastReply, stopToast,
  optOutToast, optInToast, ensureToastState, TOAST_LIMITS,
} from '../lib/toast.js';
import { createRiddleGame, normalizeAnswer, answerMatches } from '../lib/riddle.js';

const CHAT = '120363000000000000@g.us';
const GIRL = '2348011111111@s.whatsapp.net';
const GUY = '2348022222222@s.whatsapp.net';
const T0 = 1_800_000_000_000;

function freshSettings() { return {}; }
function start(settings, over = {}) {
  return startToast({
    settings, chatJid: CHAT, target: GIRL, starter: GUY,
    starterName: 'Jasper', targetTag: '@2348011111111', now: T0, rng: () => 0.1, ...over,
  });
}
const reply = (settings, text, now = T0 + 1000) =>
  handleToastReply({ settings, chatJid: CHAT, sender: GIRL, text, now });

test('toast commands registered, count grew by toast+riddle controls', () => {
  for (const n of ['toast', 'toaststop', 'notoast', 'toastok', 'riddle', 'guess', 'hint', 'reveal']) {
    assert.equal(registry.get(n)?.name, n, `.${n} missing`);
  }
  assert.equal(registry.get('a')?.name, 'guess');
  assert.equal(registry.get('guessnumber')?.name, 'guessnumber');
  const names = allCommands.map((c) => c.name);
  assert.equal(new Set(names).size, names.length, 'duplicate command names');
  console.log(`registry ${names.length} unique commands`);
});

test('opener asks consent, names starter and bot, tags target only', () => {
  const s = freshSettings();
  const res = start(s);
  assert.equal(res.ok, true);
  assert.match(res.text, /NBA JASPER BOT/);
  assert.match(res.text, /Jasper/);
  assert.match(res.text, /@2348011111111/);
  assert.match(res.text, /\.notoast/);
  assert.deepEqual(res.mentions, [GIRL]);
});

test('one line per reply, 5 steps then handover and close', () => {
  const s = freshSettings();
  start(s);
  const answers = ['yes', 'My name na Ada, day dey fine', 'I like music and good food well well',
    'I dey build my business this year', 'Yes e fit say hello, no wahala'];
  let out;
  answers.forEach((a, i) => {
    out = reply(s, a, T0 + (i + 1) * 60000);
    assert.ok(out?.text, `step ${i + 1} reply`);
    assert.deepEqual(out.mentions, [], 'no tags after opener');
  });
  assert.equal(out.closed, true);
  assert.match(out.text, /Jasper/);
  assert.equal(reply(s, 'hello again', T0 + 400000), null, 'session closed');
});

test('classifier: stop/no/boyfriend/minor/hostile/who/isbot/dry/engaged', () => {
  assert.equal(classifyToastReply('no', 0), 'stop');
  assert.equal(classifyToastReply('stop texting me', 2), 'stop');
  assert.equal(classifyToastReply('no wahala', 0), 'engaged');
  assert.equal(classifyToastReply('I get boyfriend abeg', 1), 'boyfriend');
  assert.equal(classifyToastReply("I'm 16", 1), 'minor');
  assert.equal(classifyToastReply('I am 22 years old', 1), 'engaged');
  assert.equal(classifyToastReply('you dey craze? useless bot', 1), 'hostile');
  assert.equal(classifyToastReply('who be this?', 0), 'who');
  assert.equal(classifyToastReply('are you a bot?', 0), 'isbot');
  assert.equal(classifyToastReply('ok', 2), 'dry');
  assert.equal(classifyToastReply('ok', 0), 'engaged');
  assert.equal(classifyToastReply('I love cooking and travelling', 2), 'engaged');
});

test('stop/boyfriend/minor close and opt out permanently', () => {
  for (const text of ['no', 'I have a boyfriend', "I'm 15"]) {
    const s = freshSettings();
    start(s);
    const out = reply(s, text);
    assert.equal(out.closed, true, text);
    assert.ok(ensureToastState(s).optout[GIRL], `${text} opts out`);
    const again = start(s, { now: T0 + 10 * 86400000 });
    assert.equal(again.ok, false, 'opted-out target cannot be toasted again');
  }
});

test('dry three times closes, engaged/playful resets dry count', () => {
  const s = freshSettings();
  start(s);
  reply(s, 'yes');
  let out = reply(s, 'ok', T0 + 2000);
  assert.equal(out.closed, false);
  out = reply(s, 'I like jollof rice pass anything', T0 + 3000);
  assert.equal(out.closed, false);
  out = reply(s, '😂😂', T0 + 4000);
  assert.equal(out.classification, 'playful', 'laughter is engagement');
  out = reply(s, 'k', T0 + 5000);
  assert.equal(out.closed, false, 'first dry');
  out = reply(s, 'kk', T0 + 6000);
  assert.equal(out.closed, false, 'second dry');
  out = reply(s, 'fine', T0 + 7000);
  assert.equal(out.closed, true, 'third dry closes');
});

test('who/isbot answered without advancing, then consent still works', () => {
  const s = freshSettings();
  start(s);
  let out = reply(s, 'who be this?');
  assert.match(out.text, /NBA JASPER BOT/);
  assert.equal(out.closed, false);
  out = reply(s, 'yes', T0 + 2000);
  assert.equal(out.step, 1);
});

test('timeout is silent: expired session returns null, no nudge', () => {
  const s = freshSettings();
  start(s);
  const out = reply(s, 'yes', T0 + TOAST_LIMITS.sessionTimeoutMs + 1);
  assert.equal(out, null);
  assert.deepEqual(ensureToastState(s).sessions, {});
});

test('limits: one per target, starter cooldown, optout/optin, stop', () => {
  const s = freshSettings();
  assert.equal(start(s).ok, true);
  assert.equal(start(s).ok, false, 'already running');
  assert.equal(stopToast({ settings: s, chatJid: CHAT, sender: GUY, now: T0 + 1000 }), 1);
  // target cooldown after close
  assert.equal(start(s, { now: T0 + 2000 }).ok, false);
  optOutToast({ settings: s, sender: GIRL, now: T0 });
  assert.equal(optInToast({ settings: s, sender: GIRL }), true);
  // starter cooldown after target cooldown expires
  const later = T0 + TOAST_LIMITS.targetCooldownMs + 1000;
  assert.equal(start(s, { now: later }).ok, true);
});

test('riddle: answer never in start, one active, guess normalization', () => {
  let timerFn;
  const game = createRiddleGame({
    setTimeoutFn: (fn) => { timerFn = fn; return { unref() {} }; },
    clearTimeoutFn: () => {},
  });
  const r = { q: 'What has keys but no doors?', a: 'A piano' };
  assert.equal(game.start('c1', r, { now: T0, onTimeout: () => {} }).ok, true);
  assert.equal(game.start('c1', r, { now: T0 + 1000 }).ok, false, 'one active per chat');
  assert.equal(normalizeAnswer('  The PIANOS!! '), 'piano');
  assert.equal(answerMatches('piano', 'A piano'), true);
  assert.equal(answerMatches('na piano be that', 'A piano'), true);
  assert.equal(game.guess('c1', 'keyboard', T0 + 2000).correct, false);
  const win = game.guess('c1', 'Piano!', T0 + 3000);
  assert.equal(win.correct, true);
  assert.equal(game.get('c1', T0 + 4000), null, 'closed after solve');
  assert.equal(typeof timerFn, 'function');
});

test('riddle: hint locked before 60s, timeout auto-reveals at 3min', () => {
  let timerFn; let timedOut = null;
  const game = createRiddleGame({
    setTimeoutFn: (fn) => { timerFn = fn; return { unref() {} }; },
    clearTimeoutFn: () => {},
  });
  game.start('c2', { q: 'I run but never walk?', a: 'A river' }, {
    now: T0, onTimeout: (g) => { timedOut = g; },
  });
  assert.equal(game.hint('c2', T0 + 30000).ok, false);
  const hint = game.hint('c2', T0 + 61000);
  assert.equal(hint.ok, true);
  assert.match(hint.hint, /R/);
  assert.doesNotMatch(hint.hint, /river/i);
  timerFn(); // fire the 3-minute timer
  assert.equal(timedOut?.a, 'A river');
  assert.equal(game.get('c2', T0 + 181000), null);
});

test('riddle command: group answer DMd to owner only, not in group reply', async () => {
  const sent = [];
  const replies = [];
  const ctx = {
    sender: GUY, jid: CHAT, isGroup: true, isOwner: false, ownerNumber: '2349010809436',
    args: [], text: '', prefix: '.', settings: {}, startedAt: Date.now(),
    sock: { sendMessage: async (jid, content) => { sent.push({ jid, content }); return {}; } },
    reply: async (t) => { replies.push(String(t)); return t; },
  };
  await registry.get('riddle').run(ctx);
  assert.equal(replies.length, 1);
  assert.doesNotMatch(replies[0], /Answer:/);
  assert.equal(sent.length, 1, 'one owner DM');
  assert.equal(sent[0].jid, '2349010809436@s.whatsapp.net');
  assert.match(sent[0].content.text, /Answer:/);
  const answer = sent[0].content.text.split('Answer: *')[1].replace('*', '');
  assert.ok(!replies[0].includes(answer), 'answer not leaked in group');
  // reveal by non-admin refused, owner allowed
  ctx.isOwner = false; ctx.sender = GIRL;
  await registry.get('reveal').run(ctx);
  assert.match(replies.at(-1), /Only the bot owner/);
  ctx.isOwner = true;
  await registry.get('reveal').run(ctx);
  assert.ok(replies.at(-1).includes(answer));
});

test('toast: LID mention, reply arrives as PN+LID aliases (Sarat case)', () => {
  const s = freshSettings();
  const LID = '987654321098765@lid';
  const res = start(s, { target: LID, targetTag: '@987654321098765' });
  assert.equal(res.ok, true);
  // Her reply: sender resolved to phone JID, raw participant is the LID.
  const out = handleToastReply({
    settings: s, chatJid: CHAT, sender: GIRL,
    senderAliases: [GIRL, LID], text: 'yes', now: T0 + 60000,
  });
  assert.ok(out?.text, 'bot must answer her yes');
  assert.equal(out.classification, 'engaged');
  // A third person quoting the opener must not advance it.
  const other = handleToastReply({
    settings: s, chatJid: CHAT, sender: '2348033333333@s.whatsapp.net',
    senderAliases: ['2348033333333@s.whatsapp.net'], text: 'yes', now: T0 + 70000,
  });
  assert.equal(other, null);
});

test('toast: PN mention, reply LID-only with PN alias learned', () => {
  const s = freshSettings();
  const LID = '111222333444555@lid';
  start(s, { targetAliases: [GIRL, LID] });
  const out = handleToastReply({
    settings: s, chatJid: CHAT, sender: LID,
    senderAliases: [LID, GIRL], text: 'yes', now: T0 + 60000,
  });
  assert.ok(out?.text);
});

test('toast: owner stop gives short cooldown, not 24h lockout', () => {
  const s = freshSettings();
  start(s);
  assert.equal(stopToast({ settings: s, chatJid: CHAT, sender: GUY, isOwner: true, now: T0 + 1000 }), 1);
  const again = start(s, { now: T0 + 11 * 60 * 1000 });
  assert.equal(again.ok, true, 'restart allowed after short cooldown');
});

test('toast: duplicate/backlog yes never double-advances (Sarat case)', () => {
  const s = freshSettings();
  start(s);
  const first = handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: 'yes', messageId: 'A1', sentAt: T0 + 60000, now: T0 + 60000 });
  assert.ok(first?.text);
  // Same message redelivered after restart
  assert.equal(handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: 'yes', messageId: 'A1', sentAt: T0 + 60000, now: T0 + 120000 }), null);
  // Stale backlog message sent before bot's last line
  assert.equal(handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: 'yes', messageId: 'A0', sentAt: T0 + 1000, now: T0 + 121000 }), null);
  // Fresh repeated yes: re-ask current question once, no dry line, then quiet
  const reask = handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: 'yes', messageId: 'A2', sentAt: T0 + 122000, now: T0 + 122000 });
  assert.match(reask.text, /call you|name/i);
  assert.equal(handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: 'yes', messageId: 'A3', sentAt: T0 + 123000, now: T0 + 123000 }), null);
  // Confusion clarifies, does not count dry
  const clarify = handleToastReply({ settings: s, chatJid: CHAT, sender: GIRL, text: '??', messageId: 'A4', sentAt: T0 + 124000, now: T0 + 124000 });
  assert.match(clarify.text, /Sorry, let me say it simply/);
});

test('toast: owner force bypasses cooldown, never opt-out', () => {
  const s = freshSettings();
  start(s);
  stopToast({ settings: s, chatJid: CHAT, sender: GIRL, now: T0 + 1000 });
  const blocked = start(s, { now: T0 + 11 * 60 * 1000 });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /hour/);
  const forced = start(s, { now: T0 + 11 * 60 * 1000, force: true });
  assert.equal(forced.ok, true);
});

test('reply: contextual, reads quoted text, no generic line', async () => {
  const { classifyQuoted, contextualReply } = await import('../lib/reply.js');
  assert.equal(classifyQuoted('Omo what going on here'), 'question');
  assert.equal(classifyQuoted('thank you so much'), 'thanks');
  assert.equal(classifyQuoted('😂😂😂'), 'laugh');
  const settings = {};
  const out = contextualReply({ settings, quotedText: 'Omo what going on here', tag: '@Prince', rng: () => 0 });
  assert.match(out.text, /@Prince/);
  assert.doesNotMatch(out.text, /thank you for sharing|wishing you nothing but goodness/i);
  const out2 = contextualReply({ settings, quotedText: 'Omo what going on here', tag: '@Prince', rng: () => 0 });
  assert.notEqual(out2.text, out.text, 'no immediate repeat');
});

test('antibug: detects payloads, normal text passes', async () => {
  const { detectBugPayload } = await import('../lib/antibug.js');
  assert.equal(detectBugPayload({ text: 'Hello everyone, how is your day going?' }), null);
  assert.equal(detectBugPayload({ text: '😂'.repeat(100) }), null);
  assert.ok(detectBugPayload({ text: 'a'.repeat(21000) }));
  assert.ok(detectBugPayload({ text: 'x'.repeat(1500) }));
  assert.ok(detectBugPayload({ text: 'hi', mentionedCount: 40 }));
  assert.ok(detectBugPayload({ text: 'ok', quotedText: 'y'.repeat(21000) }));
  assert.equal(registry.get('antibug')?.name, 'antibug');
});
