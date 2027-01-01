// NBA JASPER BOT V4 daily-work commands — batch 1 (launch priority).
// New/promoted names only. Existing priority commands (store, prices,
// order, myorder, data, diamonds, sensitivity, website, quote, caption)
// stay in their original modules and were improved there, so the registry
// never carries duplicate names. Live .tweak stays in premium.js (not duplicated here).
import { config } from '../config.js';
import { loadSettings, saveSettings } from '../lib/settings.js';
import { rankText } from '../lib/store.js';
import {
  clean, parseAmount, naira, dataPricesText, payDetailsText, buyDataText,
  airtimeText, ffNameText, squadNameText, ffChallengeText,
  invoiceText, productDescText, studyPlanText, quizText, splitBillText,
  saveCalcText,
} from '../lib/v4daily.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });
const premiumOnly = { premium: true };

const MAX_NOTES = 30;
const MAX_EXPENSES = 100;
const MAX_REMINDERS_PER_USER = 10;

export default [
  cmd('paydetails', [], 'STORE', 'Payment details: .paydetails or .paydetails data', async (ctx) =>
    ctx.reply(payDetailsText(ctx.args[0]))),
  cmd('dataprices', [], 'STORE', 'Cheap data prices by network', async (ctx) =>
    ctx.reply(dataPricesText(ctx.args[0]))),
  cmd('buydata', [], 'STORE', 'Buy data: .buydata mtn 1gb 09012345678', async (ctx) =>
    ctx.reply(buyDataText(ctx.args))),
  cmd('airtime', [], 'STORE', 'Cheap airtime for all networks', async (ctx) =>
    ctx.reply(airtimeText())),
  cmd('rankup', [], 'STORE', 'Rank Up Deal prices and order steps', async (ctx) => {
    const stars = Math.floor(Number(ctx.args[0]));
    if (Number.isInteger(stars) && stars > 0 && stars <= 1000) {
      const price = stars >= 100 ? stars * 100 : stars * 50;
      return ctx.reply(`🏆 *Rank Up Deal*\n⭐ ${stars} stars = *${naira(price)}*\n(Heroic 30→40 stars special: ₦500 · 100+ stars: ₦100/star)\nSquad play only — no account login ✅\nOrder: .order or WhatsApp ${config.store.whatsapp}`);
    }
    return ctx.reply(rankText());
  }),
  cmd('ffname', [], 'STORE', 'Stylish Free Fire nickname ideas: .ffname Jasper', async (ctx) =>
    ctx.reply(ffNameText(ctx.text))),
  cmd('squadname', [], 'STORE', 'Squad name ideas: .squadname pro/funny/dark/nigerian', async (ctx) =>
    ctx.reply(squadNameText(ctx.args[0]))),
  cmd('ffchallenge', [], 'STORE', 'Daily Free Fire challenge', async (ctx) =>
    ctx.reply(ffChallengeText())),
  cmd('invoice', [], 'PREMIUM', 'Invoice text: .invoice 2000 Item | Customer (premium)', async (ctx) =>
    ctx.reply(invoiceText(ctx.args, false)), premiumOnly),
  cmd('receipttext', [], 'PREMIUM', 'Payment-received text after you confirm payment (premium)', async (ctx) =>
    ctx.reply(invoiceText(ctx.args, true)), premiumOnly),
  cmd('productdesc', [], 'PREMIUM', 'Product description writer (premium)', async (ctx) =>
    ctx.reply(productDescText(ctx.text)), premiumOnly),
  cmd('studyplan', [], 'TOOLS', 'Study timetable: .studyplan maths 14', async (ctx) =>
    ctx.reply(studyPlanText(ctx.args))),
  cmd('jambquiz', [], 'TOOLS', 'Original JAMB-style practice question', async (ctx) =>
    ctx.reply(quizText('jamb', ctx.sender, ctx.args[0]))),
  cmd('waecquiz', [], 'TOOLS', 'Original WAEC-style practice question', async (ctx) =>
    ctx.reply(quizText('waec', ctx.sender, ctx.args[0]))),
  cmd('splitbill', [], 'TOOLS', 'Split a bill: .splitbill 18000 4', async (ctx) =>
    ctx.reply(splitBillText(ctx.args))),
  cmd('savecalc', [], 'TOOLS', 'Savings goal calculator: .savecalc 50000 1000 daily', async (ctx) =>
    ctx.reply(saveCalcText(ctx.args))),
  cmd('expense', [], 'TOOLS', 'Track expenses: .expense 500 transport · .expense list', async (ctx) => {
    const s = loadSettings();
    s.v4Expenses ||= {};
    const mine = s.v4Expenses[ctx.sender] ||= [];
    const amount = parseAmount(ctx.args[0]);
    const item = clean(ctx.args.slice(1).join(' '), 80);
    if (!amount || !item) {
      if (!mine.length) return ctx.reply('🧾 No expenses saved yet.\nAdd one: .expense 500 transport');
      const today = new Date().toDateString();
      const todayTotal = mine.filter((e) => new Date(e.at).toDateString() === today)
        .reduce((sum, e) => sum + e.amount, 0);
      const recent = mine.slice(-10).reverse()
        .map((e) => `• ${naira(e.amount)} — ${e.item} (${new Date(e.at).toDateString()})`).join('\n');
      return ctx.reply(`🧾 *Your Expenses*\nToday total: *${naira(todayTotal)}*\n\n${recent}\n\nAdd: .expense 500 transport`);
    }
    mine.push({ amount, item, at: new Date().toISOString() });
    if (mine.length > MAX_EXPENSES) mine.splice(0, mine.length - MAX_EXPENSES);
    saveSettings();
    return ctx.reply(`🧾 Saved: *${naira(amount)}* — ${item}\nSee your list: .expense`);
  }),
  cmd('note', [], 'TOOLS', 'Personal notes: .note call Prince · .note list · .note del 1', async (ctx) => {
    const s = loadSettings();
    s.v4Notes ||= {};
    const mine = s.v4Notes[ctx.sender] ||= [];
    const sub = (ctx.args[0] || '').toLowerCase();
    if (!ctx.text || sub === 'list') {
      return ctx.reply(mine.length
        ? `📝 *Your Notes*\n${mine.map((n, i) => `${i + 1}. ${n.text}`).join('\n')}\n\nDelete: .note del 1`
        : '📝 No notes yet. Save one: .note call Prince');
    }
    if (sub === 'del' || sub === 'delete') {
      const index = Math.floor(Number(ctx.args[1])) - 1;
      if (!(index >= 0 && index < mine.length)) return ctx.reply('📝 Usage: .note del 1');
      const [gone] = mine.splice(index, 1);
      saveSettings();
      return ctx.reply(`✅ Deleted note: ${gone.text}`);
    }
    if (mine.length >= MAX_NOTES) return ctx.reply(`📝 Note limit reached (${MAX_NOTES}). Delete one first: .note del 1`);
    const text = clean(ctx.text, 280);
    mine.push({ text, at: new Date().toISOString() });
    saveSettings();
    return ctx.reply(`📝 Note saved (${mine.length}/${MAX_NOTES}). See them: .note list`);
  }),
  cmd('remind', [], 'PREMIUM', 'Reminder: .remind 10m post status (premium)', async (ctx) => {
    const match = ctx.text.match(/^(\d+)\s*(m|min|h|hour|hours|d|day|days)\s+(.+)$/i);
    if (!match) return ctx.reply('⏰ Usage: .remind 10m post status\n(.remind 2h training · .remind 1d renew server)');
    const amount = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    const ms = unit.startsWith('d') ? amount * 86400000
      : unit.startsWith('h') ? amount * 3600000 : amount * 60000;
    if (!amount || ms > 7 * 86400000) return ctx.reply('⏰ Maximum reminder time is 7 days.');
    const s = loadSettings();
    s.schedules ||= [];
    const mine = s.schedules.filter((x) => x.by === ctx.sender).length;
    if (mine >= MAX_REMINDERS_PER_USER) {
      return ctx.reply(`⏰ Reminder limit reached (${MAX_REMINDERS_PER_USER} waiting). Let some finish first.`);
    }
    s.schedules.push({
      id: Date.now(), jid: ctx.jid, text: clean(match[3], 280),
      at: Date.now() + ms, by: ctx.sender,
    });
    saveSettings();
    return ctx.reply(`⏰ Reminder set! I will remind you here in ${amount}${unit[0]}: ${clean(match[3], 120)}`);
  }, premiumOnly),
];
