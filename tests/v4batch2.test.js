// V4 batch-2 tests. No socket, no network, no live sessions, no email sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allCommands, registry } from '../commands/index.js';
import batch2 from '../commands/v4batch2.js';
import {
  buyAirtimeText, networkText, buyDiamondsText, rankCalcText,
  profitCalcText, discountCalcText, passwordGenText, validEmail,
} from '../lib/v4batch2.js';

function mockCtx(overrides = {}) {
  const replies = [];
  return {
    replies, sender: '2348111111111@s.whatsapp.net',
    jid: '2348111111111@s.whatsapp.net',
    isGroup: false, isOwner: false, isPremium: true,
    args: [], text: '', prefix: '.', settings: {}, startedAt: Date.now(),
    commandCount: allCommands.length,
    reply: async (t) => { replies.push(String(t)); return t; },
    send: async (t) => { replies.push(JSON.stringify(t)); return t; },
    ...overrides,
  };
}
const run = async (name, overrides = {}) => {
  const ctx = mockCtx(overrides);
  if (overrides.text && !overrides.args) ctx.args = overrides.text.split(/\s+/).filter(Boolean);
  await registry.get(name).run(ctx);
  return ctx.replies.join('\n');
};

test('registry: batch2 names are real, unique, no alias collisions', () => {
  const names = allCommands.map((c) => c.name);
  assert.equal(new Set(names).size, names.length, 'duplicate command names');
  for (const c of batch2) assert.equal(registry.get(c.name)?.name, c.name, `.${c.name} missing/alias-only`);
  const nameSet = new Set(names);
  for (const c of allCommands) {
    for (const a of c.aliases || []) assert.ok(!nameSet.has(a) || a === c.name, `alias .${a} collides`);
  }
  console.log(`registry count: ${names.length} unique, ${registry.size} names incl. aliases; batch2=${batch2.length}`);
});

test('store/data helpers validate and use known prices', () => {
  assert.match(buyAirtimeText(['mtn', '500', '09012345678']), /Airtime Order Summary/);
  assert.match(buyAirtimeText(['mtn', '500', '123']), /Usage: \.buyairtime/);
  assert.match(networkText('09012345678'), /Airtel/);
  assert.match(networkText('09012345678'), /porting/);
  assert.match(buyDiamondsText(['110', '1234567890']), /₦1,471/);
  assert.match(buyDiamondsText(['999', '1234567890']), /Usage: \.buydiamonds/);
  assert.match(rankCalcText(['30', '40']), /₦500/);
  assert.match(rankCalcText(['100']), /₦10,000/);
});

test('calculators and password generator', () => {
  assert.match(profitCalcText(['700', '1000']), /Profit.*₦300/);
  assert.match(profitCalcText(['1000', '700']), /Loss.*₦300/);
  assert.match(discountCalcText(['10000', '20']), /You pay: \*₦8,000\*/);
  assert.match(discountCalcText(['10000', '200']), /Usage/);
  const out = passwordGenText(16);
  assert.match(out, /does not store it/);
  assert.ok(out.split('\n')[1].length === 16);
});

test('mailschool: draft only, confirmation required, never sends or asks password', async () => {
  assert.equal(validEmail('student@gmail.com'), true);
  assert.equal(validEmail('not-an-email'), false);
  assert.match(await run('mailschool', {}), /Draft Helper/);
  assert.match(await run('mailschool', { text: 'bad | also-bad | Hi | Hello' }), /Draft Helper/);
  const draft = await run('mailschool', {
    text: 'student@gmail.com | info@school.edu.ng | Admission Enquiry | Please, when does screening start?',
  });
  assert.match(draft, /NOT SENT/);
  assert.match(draft, /never ask for your email password/);
  const confirmed = await run('mailschool', { text: 'confirm' });
  assert.match(confirmed, /Draft confirmed/);
  assert.match(confirmed, /send it yourself/);
  assert.match(confirmed, /bot does not send email/);
  // Draft is consumed; second confirm finds nothing.
  assert.match(await run('mailschool', { text: 'confirm' }), /No school email draft waiting/);
  // Cancel path.
  await run('mailschool', { text: 'student@gmail.com | info@school.edu.ng | Fees | How much is acceptance fee?' });
  assert.match(await run('mailschool', { text: 'cancel' }), /discarded. Nothing was sent/);
});

test('school scope is legitimate: no leaked questions, no fake SIWES', async () => {
  assert.match(await run('schoolhelp', {}), /no leaked exam questions/);
  assert.match(await run('siweshelp', {}), /will not invent/);
  assert.match(await run('admission', {}), /Never pay anybody who promises admission/);
  assert.match(await run('essayoutline', { text: 'discipline' }), /in your own words/);
});

test('checkpremium and pricelist premium gate', async () => {
  assert.equal(registry.get('pricelist').premium, true);
  assert.match(await run('pricelist', { text: 'MTN 1GB 500, Glo 1GB 300' }), /MTN 1GB — \*₦500\*/);
  assert.match(await run('checkpremium', { isOwner: true }), /owner/);
  assert.match(await run('checkpremium', { sender: '2348999999999@s.whatsapp.net' }), /No active premium|Premium active/);
});

test('passwordgen refuses in group', async () => {
  assert.match(await run('passwordgen', { isGroup: true }), /private chat/);
});

test('smoke: every batch2 command replies without throwing', async () => {
  const cases = {
    products: {}, product: { text: 'powerbank' }, services: {}, paid: { text: 'data' },
    storelink: {}, faqstore: {}, buyairtime: { text: 'glo 500 09012345678' },
    network: { text: '08031234567' }, databalance: {}, airtimebalance: {},
    datacode: { text: 'mtn' }, proof: {}, datafaq: {},
    buydiamonds: { text: '231 1234567890' }, rankcalc: { text: '30 40' },
    pricelist: { text: 'Data 500, Airtime 100' }, hashtags: { text: 'free fire' },
    clanname: { text: 'pro' }, ffcombo: { text: 'rusher' }, ffweapon: { text: 'mp40' },
    ffmap: { text: 'bermuda' }, ffquiz: {}, ffsettings: {}, hud: { text: 'rusher' },
    customroom: { text: '1v1' }, tournament: { text: '8' }, botservice: {},
    businessname: { text: 'tech' }, slogan: { text: 'NBA JASPER TECH' },
    thankcustomer: {}, bio: { text: 'gaming' }, schoolhelp: {}, admission: {},
    mailschool: {}, necoquiz: {}, englishquiz: {},
    essayoutline: { text: 'discipline' }, explain: { text: 'photosynthesis' },
    formula: { text: 'speed' }, examcountdown: { text: 'JAMB 2027-04-01' },
    siweshelp: {}, cvoutline: {}, letter: { text: 'permission' },
    profitcalc: { text: '700 1000' }, discountcalc: { text: '10000 20' },
    expenses: {}, budget: { text: '50000' }, recipe: { text: 'jollof' },
    workout: { text: '15' }, daysuntil: { text: '2027-12-25' }, passwordgen: {},
    proverb: {}, affirmation: {}, debate: {}, thisorthat: {}, mostlikely: {},
    nickname: { text: 'Mubarak' }, teamname: { text: 'gaming' },
    menustore: {}, menuff: {}, menubusiness: {}, menustudy: {},
    menupremium: {}, new: {}, checkpremium: {},
  };
  assert.equal(Object.keys(cases).length, batch2.length, 'smoke case for every batch2 command');
  for (const [name, over] of Object.entries(cases)) {
    const out = await run(name, over);
    assert.ok(out.length > 10, `.${name} gave no reply`);
  }
});
