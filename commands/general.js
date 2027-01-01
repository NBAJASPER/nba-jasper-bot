import { config } from '../config.js';
import { pick, formatUptime, fetchText, numberOf } from '../lib/utils.js';
import { jokes, facts, quotes, eightBall } from '../lib/fun.js';
import { isPremium } from '../lib/settings.js';
import { businessQuoteText } from '../lib/v4daily.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });

export default [
  cmd('menu', ['start', 'help', 'list'], 'GENERAL', 'Show the bot menu', async (ctx) => ctx.showMenu()),
  cmd('ping', ['speed'], 'GENERAL', 'Check bot speed', async (ctx) => {
    const t = Date.now();
    await ctx.reply(`🏓 Pong!\n⚡ Speed: *${Date.now() - t}ms*\n⏱️ Uptime: ${formatUptime(Date.now() - ctx.startedAt)}`);
  }),
  cmd('uptime', ['runtime', 'alive'], 'GENERAL', 'Bot uptime', async (ctx) =>
    ctx.reply(`🤖 *${config.botName}* is alive ✅\n⏱️ Uptime: *${formatUptime(Date.now() - ctx.startedAt)}*\n👑 Owner: ${ctx.settings.ownerName || config.ownerName}\n🔖 Mode: ${ctx.settings.mode || config.mode}`)),
  cmd('owner', ['creator', 'dev'], 'GENERAL', 'Owner contact', async (ctx) =>
    ctx.reply(`👑 *Owner:* ${ctx.settings.ownerName || config.ownerName}\n📲 WhatsApp: ${config.store.whatsapp}\n🔗 ${config.store.whatsappLink}\n🎮 Store: ${config.store.name}\n🌐 ${config.store.website}\n🎵 TikTok: ${config.store.tiktok}`)),
  cmd('joke', ['jokes'], 'GENERAL', 'Random joke', async (ctx) => ctx.reply(`😂 ${pick(jokes)}`)),
  cmd('fact', ['facts'], 'GENERAL', 'Random fact', async (ctx) => ctx.reply(`🧠 ${pick(facts)}`)),
  cmd('quote', [], 'GENERAL', 'Motivational quote, or business quotation: .quote website business (premium)', async (ctx) => {
    if (!ctx.text) return ctx.reply(pick(quotes));
    if (!ctx.isPremium) return ctx.reply('👑 *Premium command.* Business quotations (.quote website business) are for premium users. Type .premium for pricing (₦1,000/30 days).');
    return ctx.reply(businessQuoteText(ctx.text));
  }),
  cmd('8ball', ['eightball'], 'GENERAL', 'Ask the magic 8-ball', async (ctx) => {
    if (!ctx.text) return ctx.reply('🎱 Ask a question: .8ball Will I win today?');
    return ctx.reply(`🎱 *Question:* ${ctx.text}\n*Answer:* ${pick(eightBall)}`);
  }),
  cmd('weather', [], 'GENERAL', 'Weather for a city', async (ctx) => {
    const city = ctx.text || 'Lagos';
    try {
      const out = await fetchText(`https://wttr.in/${encodeURIComponent(city)}?format=%l:+%c+%t,+feels+%f,+humidity+%h,+wind+%w,+rain+%p`);
      return ctx.reply(`🌤️ ${out.trim()}`);
    } catch {
      return ctx.reply('🌤️ The weather service is not responding right now. Try again later, e.g. .weather Abuja');
    }
  }),
  cmd('jid', ['id', 'userid'], 'GENERAL', 'Your WhatsApp ID', async (ctx) =>
    ctx.reply(`🆔 Your JID: ${ctx.sender}\n📱 Number: ${numberOf(ctx.sender)}\n💬 Chat JID: ${ctx.jid}`)),
  cmd('pair', ['pair2'], 'GENERAL', 'How pairing works', async (ctx) =>
    ctx.reply('🔗 *Pairing*\nPairing happens where the bot is running (PC/panel/Termux), not inside the chat.\nSet PAIRING_NUMBER in .env, start the bot, and enter the code in WhatsApp → Linked devices → Link with phone number.\n⚠️ Use a spare number first. Do not pair your main number on any free bot website.')),
  cmd('script', ['sc', 'repo', 'github'], 'GENERAL', 'About this bot', async (ctx) =>
    ctx.reply(`🤖 *${config.botName}*\nOriginal bot code built for ${config.store.name}.\nType ${config.prefix}menu to see commands.`)),

  cmd('info', ['cmdinfo', 'commandinfo'], 'GENERAL', 'Command details: .info <command>', async (ctx) => {
    const name = (ctx.args[0] || '').replace(/^\./, '').toLowerCase();
    if (!name) return ctx.reply('ℹ️ Usage: .info <command>\nExample: .info store');
    const found = ctx.commandInfo?.(name);
    if (!found) return ctx.reply(`ℹ️ No command called .${name}. Type .menu to see all commands.`);
    return ctx.reply(`ℹ️ *.${found.name}*\n📂 Category: ${found.category}\n📝 ${found.desc}${found.aliases?.length ? `\n🔁 Aliases: ${found.aliases.map((a) => '.' + a).join(', ')}` : ''}`);
  }),
  cmd('channel', ['updates', 'follow'], 'GENERAL', 'Official WhatsApp updates channel', async (ctx) =>
    ctx.reply(config.channelLink ? `📣 *NBA JASPER BOT Updates*\nJoin the official channel for new commands and announcements:\n${config.channelLink}` : '📣 Official updates channel coming soon.')),
  cmd('menu2', ['textmenu'], 'GENERAL', 'Text-only menu', async (ctx) => ctx.showMenu(true)),
  cmd('version', ['ver'], 'GENERAL', 'Bot version', async (ctx) =>
    ctx.reply(`🤖 *${ctx.settings.botName || config.botName}* v4.0.0 — ${ctx.commandCount || ''} Commands Edition 🔥\nDaily work in seconds. Type ${ctx.prefix}menu to explore.`)),
  cmd('mypremium', ['premiumstatus'], 'GENERAL', 'Check your premium status', async (ctx) =>
    ctx.reply(ctx.isOwner || isPremium(ctx.sender)
      ? '👑 You have premium access. Enjoy .imagine and .logo!'
      : '⭐ You are on the free plan. Premium unlocks .imagine and .logo — ask the owner to add you.')),
];
