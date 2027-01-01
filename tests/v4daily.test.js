// V4 batch-1 smoke/unit tests. No socket, no network, no live sessions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allCommands, registry } from '../commands/index.js';
import {
  buyDataText, payDetailsText, splitBillText, saveCalcText, quizText,
  businessQuoteText, invoiceText, tweakText, studyPlanText, QUIZZES,
} from '../lib/v4daily.js';
import { startOrder, handleOrderMessage, pendingOrders } from '../lib/orders.js';
import { sensitivityText, diamondsText } from '../lib/store.js';

const PRIORITY = `store prices order myorder paydetails data dataprices buydata airtime diamonds sensitivity rankup tweak ffname squadname ffchallenge website quote invoice receipttext productdesc caption studyplan jambquiz waecquiz splitbill savecalc expense note remind`.split(' ');

function mockCtx(overrides = {}) {
  const replies = [];
  return {
    replies,
    sender: '2348000000000@s.whatsapp.net',
    jid: '2348000000000@s.whatsapp.net',
    isGroup: false, isOwner: false, isPremium: true,
    args: [], text: '', prefix: '.', settings: {}, startedAt: Date.now(),
    commandCount: allCommands.length,
    reply: async (t) => { replies.push(String(t)); return t; },
    send: async (t) => { replies.push(JSON.stringify(t)); return t; },
    showMenu: async () => 'menu',
    commandInfo: (n) => registry.get(n) || null,
    ...overrides,
  };
}
const run = async (name, overrides) => {
  const ctx = mockCtx(overrides);
  if (overrides?.text && !overrides.args) ctx.args = overrides.text.split(/\s+/).filter(Boolean);
  await registry.get(name).run(ctx);
  return ctx.replies.join('\n');
};

test('registry: unique names, all 30 priority commands are real names', () => {
  const names = allCommands.map((c) => c.name);
  assert.equal(new Set(names).size, names.length, 'duplicate command names');
  for (const p of PRIORITY) assert.equal(registry.get(p)?.name, p, `.${p} missing or alias-only`);
  const nameSet = new Set(names);
  for (const c of allCommands) {
    for (const a of c.aliases || []) assert.ok(!nameSet.has(a) || a === c.name, `alias .${a} collides`);
  }
  console.log(`registry count: ${names.length} unique commands, ${registry.size} names incl. aliases`);
});

test('premium gates stay on premium batch-1 commands', () => {
  for (const n of ['tweak', 'invoice', 'receipttext', 'productdesc', 'remind']) {
    assert.equal(registry.get(n).premium, true, `.${n} must be premium`);
  }
});

test('data order summary uses listed price and proof format', () => {
  const out = buyDataText(['mtn', '1gb', '09012345678']);
  assert.match(out, /₦500/);
  assert.match(out, /Proof \+ 09012345678 \+ MTN \+ 1GB/);
  assert.match(buyDataText(['mtn', '99gb', '09012345678']), /Usage: \.buydata/);
  assert.match(payDetailsText('data'), /6999597546/);
});

test('calculators validate input', () => {
  assert.match(splitBillText(['18000', '4']), /₦4,500/);
  assert.match(splitBillText(['x', '4']), /Usage/);
  assert.match(saveCalcText(['50000', '1000', 'daily']), /50 day/);
  assert.match(saveCalcText(['50000', '1000', 'yearly']), /Usage/);
});

test('quiz asks then marks the answer', () => {
  const sender = 'quiz-test@s.whatsapp.net';
  const q = quizText('jamb', sender, '');
  assert.match(q, /JAMB Practice/);
  // Answer the exact question asked (bank lookup) — deterministic, unlike
  // brute-forcing letters against a fresh random question each time.
  const asked = quizText('waec', sender, '');
  const entry = QUIZZES.waec.find(([, question]) => asked.includes(question));
  assert.ok(entry, 'asked question must come from the bank');
  assert.match(quizText('waec', sender, entry[3]), /Correct/);
});

test('business quote/invoice/receipt text, no fake bank alert', () => {
  assert.match(businessQuoteText('website business'), /₦30,000/);
  assert.match(invoiceText(['2000', 'Medium', 'Sensitivity', '|', 'Ahmad']), /Invoice/);
  const receipt = invoiceText(['900', 'Data', '|', 'Musa'], true);
  assert.match(receipt, /Payment received/);
  assert.doesNotMatch(receipt, /bank alert|credit alert/i);
});

test('tweak asks for phone, then gives tier setup with no guarantee', () => {
  assert.match(tweakText(''), /exact phone model/);
  const out = tweakText('Tecno Spark 20');
  assert.match(out, /Shooting button/);
  assert.match(out, /no headshot rate is guaranteed/);
});

test('study plan validates days', () => {
  assert.match(studyPlanText(['maths', '14']), /Study Plan — maths \(14 days\)/);
  assert.match(studyPlanText(['maths', '0']), /Usage/);
});

test('current store prices, no stale ₦5,000 sensitivity', () => {
  assert.match(sensitivityText(), /₦2,000/);
  assert.match(sensitivityText(), /₦7,000/);
  assert.doesNotMatch(sensitivityText(), /₦5,000/);
  assert.match(diamondsText(), /110 💎 — ₦1,471/);
});

test('order shortcut .order sensitivity reaches priced summary', () => {
  const key = 'order-test';
  pendingOrders.delete(key);
  assert.match(startOrder(key, 'sensitivity'), /Which setup/);
  handleOrderMessage(key, 'medium');
  handleOrderMessage(key, 'Tecno Spark 20');
  const done = handleOrderMessage(key, 'JasperFF');
  assert.match(done, /Order Summary/);
  assert.match(done, /₦2,000/);
});

test('smoke: every new/promoted command replies without throwing', async () => {
  const cases = {
    paydetails: {}, dataprices: {}, buydata: { text: 'glo 1gb 09012345678' },
    airtime: {}, rankup: { text: '10' }, tweak: { text: 'iPhone 11' },
    ffname: { text: 'Jasper' }, squadname: { text: 'nigerian' }, ffchallenge: {},
    invoice: { text: '2000 Sensitivity | Ahmad' },
    receipttext: { text: '900 Data | Musa' }, productdesc: { text: 'finger sleeves' },
    studyplan: { text: 'english 7' }, jambquiz: {}, waecquiz: {},
    splitbill: { text: '9000 3' }, savecalc: { text: '20000 500 weekly' },
    expense: { text: '500 transport' }, note: { text: 'call Prince' },
    remind: { text: '10m post status' },
  };
  for (const [name, over] of Object.entries(cases)) {
    const out = await run(name, over);
    assert.ok(out.length > 10, `.${name} gave no reply`);
  }
  // note/expense list paths + cleanup of the reminder just created
  assert.match(await run('note', { text: 'list' }), /call Prince/);
  assert.match(await run('expense', {}), /transport/);
  const { loadSettings } = await import('../lib/settings.js');
  const s = loadSettings();
  s.schedules = (s.schedules || []).filter((x) => x.by !== '2348000000000@s.whatsapp.net');
  delete s.v4Notes?.['2348000000000@s.whatsapp.net'];
  delete s.v4Expenses?.['2348000000000@s.whatsapp.net'];
});

test('improved existing commands: version count, quote gate, caption topic', async () => {
  assert.match(await run('version', {}), new RegExp(`v4\\.0\\.0 — ${allCommands.length} Commands`));
  assert.match(await run('quote', { text: 'website store' }), /₦60,000/);
  assert.match(await run('quote', { text: 'website store', isPremium: false }), /Premium command/);
  assert.ok((await run('quote', {})).length > 5, 'motivational quote still works');
  assert.match(await run('caption', { text: 'bot v4' }), /#bot #v4/);
  assert.ok((await run('caption', {})).length > 5, 'random caption still works');
  assert.match(await run('prices', {}), /Medium Sensitivity \+ Tweak: \*₦2,000\*/);
});
