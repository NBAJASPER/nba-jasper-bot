import { config } from '../config.js';
import { pick, formatUptime, fetchText, numberOf } from '../lib/utils.js';
import { jokes, facts, quotes, eightBall } from '../lib/fun.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });

export default [
  cmd('menu', ['start', 'help', 'list'], 'GENERAL', 'Show bot menu', async (ctx) => ctx.showMenu()),
  cmd('ping', ['speed'], 'GENERAL', 'Check bot speed', async (ctx) => {
    const t = Date.now();
    await ctx.reply('🏓 Pong...');
    await ctx.reply(`⚡ Speed: *${Date.now() - t}ms*\n⏱️ Uptime: ${formatUptime(Date.now() - ctx.startedAt)}`);
  }),
  cmd('uptime', ['runtime', 'alive'], 'GENERAL', 'Bot uptime', async (ctx) =>
    ctx.reply(`🤖 *${config.botName}* dey alive ✅\n⏱️ Uptime: *${formatUptime(Date.now() - ctx.startedAt)}*\n👑 Owner: ${config.ownerName}\n🔖 Mode: ${ctx.settings.mode || config.mode}`)),
  cmd('owner', ['creator', 'dev'], 'GENERAL', 'Owner contact', async (ctx) =>
    ctx.reply(`👑 *Owner:* ${config.ownerName}\n📲 WhatsApp: ${config.store.whatsapp}\n🔗 ${config.store.whatsappLink}\n🎮 Store: ${config.store.name}\n🌐 ${config.store.website}\n🎵 TikTok: ${config.store.tiktok}`)),
  cmd('joke', ['jokes'], 'GENERAL', 'Random joke', async (ctx) => ctx.reply(`😂 ${pick(jokes)}`)),
  cmd('fact', ['facts'], 'GENERAL', 'Random fact', async (ctx) => ctx.reply(`🧠 ${pick(facts)}`)),
  cmd('quote', [], 'GENERAL', 'Motivation quote', async (ctx) => ctx.reply(pick(quotes))),
  cmd('8ball', ['eightball'], 'GENERAL', 'Ask magic 8-ball', async (ctx) => {
    if (!ctx.text) return ctx.reply('🎱 Ask question: .8ball I go win today?');
    return ctx.reply(`🎱 *Question:* ${ctx.text}\n*Answer:* ${pick(eightBall)}`);
  }),
  cmd('weather', [], 'GENERAL', 'Weather for a city', async (ctx) => {
    const city = ctx.text || 'Lagos';
    try {
      const out = await fetchText(`https://wttr.in/${encodeURIComponent(city)}?format=%l:+%c+%t,+feels+%f,+humidity+%h,+wind+%w`);
      return ctx.reply(`🌤️ ${out.trim()}`);
    } catch {
      return ctx.reply('🌤️ Weather service no respond now. Try again later, e.g. .weather Abuja');
    }
  }),
  cmd('jid', ['id', 'userid'], 'GENERAL', 'Your WhatsApp ID', async (ctx) =>
    ctx.reply(`🆔 Your JID: ${ctx.sender}\n📱 Number: ${numberOf(ctx.sender)}\n💬 Chat JID: ${ctx.jid}`)),
  cmd('pair', ['pair2'], 'GENERAL', 'How pairing work', async (ctx) =>
    ctx.reply('🔗 *Pairing*\nPairing dey happen for where bot dey run (PC/panel/Termux), no be inside chat.\nSet PAIRING_NUMBER for .env, start bot, enter the code for WhatsApp → Linked devices → Link with phone number.\n⚠️ Use spare number first. No pair your main number for any free bot website.')),
  cmd('script', ['sc', 'repo', 'github'], 'GENERAL', 'About this bot', async (ctx) =>
    ctx.reply(`🤖 *${config.botName}*\nOriginal bot code wey dem build for ${config.store.name}.\nType ${config.prefix}menu to see commands.`)),
];
