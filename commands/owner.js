import { saveSettings, loadSettings, isPremium } from '../lib/settings.js';
import { numberOf, targetJids, formatUptime } from '../lib/utils.js';
import { config } from '../config.js';
import { presenceToggle } from '../lib/presence.js';

const cmd = (name, aliases, desc, run, premium = false) => ({ name, aliases, category: 'OWNER', desc, run, ownerOnly: true, premium });

const toggle = (key, label, emoji) => async (ctx) => {
  const v = (ctx.args[0] || '').toLowerCase();
  if (v === 'on') ctx.settings[key] = true;
  else if (v === 'off') ctx.settings[key] = false;
  else return ctx.reply(`${emoji} ${label} is *${ctx.settings[key] ? 'ON' : 'OFF'}*. Use .${key} on/off`);
  saveSettings();
  return ctx.reply(`${emoji} ${label} is now *${ctx.settings[key] ? 'ON' : 'OFF'}*.`);
};

export default [
  cmd('mode', ['public', 'private', 'self'], 'Bot mode public/private/self', async (ctx) => {
    let v = (ctx.args[0] || '').toLowerCase();
    if (!v && ['public', 'private', 'self'].includes(ctx.command)) v = ctx.command;
    if (!['public', 'private', 'self'].includes(v)) {
      return ctx.reply(`🔖 Mode now: *${ctx.settings.mode || 'private (config)'}*\nUse: .mode private | .mode self | .mode public\n⚠️ Public mode = higher ban risk.`);
    }
    ctx.settings.mode = v;
    saveSettings();
    return ctx.reply(`🔖 Mode changed to *${v}*.${v === 'public' ? '\n⚠️ Everyone can use the bot now — the ban risk has increased.' : ''}`);
  }),
  cmd('autoread', [], 'Auto-read messages on/off', toggle('autoread', 'Autoread', '👀')),
  cmd('autotyping', [], 'Auto-typing on/off for group/private chat (.autotyping gc/private on/off)', presenceToggle({ command: 'autotyping', gcKey: 'autotypingGc', privateKey: 'autotypingPrivate', label: 'Autotyping', emoji: '⌨️' })),
  cmd('anticall', [], 'Reject calls on/off', toggle('anticall', 'Anticall', '📵')),
  cmd('antidelete', ['antidel'], 'Recover deleted messages on/off for group/private chat (.antidelete gc/private on/off)', presenceToggle({ command: 'antidelete', gcKey: 'antideleteGc', privateKey: 'antideletePrivate', label: 'Anti-delete', emoji: '🗑️' })),
  cmd('restart', [], 'Restart the bot', async (ctx) => {
    await ctx.reply('♻️ Restarting... (the panel/pm2 will bring it back; if you run it manually, start it again)');
    setTimeout(() => process.exit(0), 500);
  }),
  cmd('broadcast', ['bc'], 'Broadcast (disabled, anti-spam)', async (ctx) =>
    ctx.reply('🚫 *Broadcast is disabled in this bot.*\nBulk messages are the fastest way to get a WhatsApp ban. Message your customers normally, or use the WhatsApp Business broadcast list in the app.')),
  cmd('settings', [], 'Show bot settings', async (ctx) =>
    ctx.reply(`⚙️ *Settings*\nMode: ${ctx.settings.mode || 'private (config)'}\nAutoread: ${ctx.settings.autoread ? 'ON' : 'OFF'}\nAutotyping: gc ${ctx.settings.autotypingGc ? 'ON' : 'OFF'} · private ${ctx.settings.autotypingPrivate ? 'ON' : 'OFF'}\nAlways online: gc ${ctx.settings.alwaysOnlineGc ? 'ON' : 'OFF'} · private ${ctx.settings.alwaysOnlinePrivate ? 'ON' : 'OFF'}\nBlue tick (premium): gc ${ctx.settings.bluetickGc ? 'ON' : 'OFF'} · private ${ctx.settings.bluetickPrivate ? 'ON' : 'OFF'}\nAnti-delete: gc ${ctx.settings.antideleteGc ? 'ON' : 'OFF'} · private ${ctx.settings.antideletePrivate ? 'ON' : 'OFF'}\nGhost: ${ctx.settings.ghost ? 'ON 👻' : 'OFF'}\nAnticall: ${ctx.settings.anticall ? 'ON' : 'OFF'}\nAutoreply: ${ctx.settings.autoreply === null ? 'AUTO' : ctx.settings.autoreply ? 'ON' : 'OFF'}\nPrefix: ${ctx.settings.prefix || config.prefix}`)),

  cmd('autoreply', [], 'Store keyword auto-reply on/off', async (ctx) => {
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') ctx.settings.autoreply = true;
    else if (v === 'off') ctx.settings.autoreply = false;
    else return ctx.reply(`💬 Autoreply is *${ctx.settings.autoreply === null ? 'AUTO (on in public mode)' : ctx.settings.autoreply ? 'ON' : 'OFF'}*. Use .autoreply on/off`);
    saveSettings();
    return ctx.reply(`💬 Store keyword auto-reply is now *${ctx.settings.autoreply ? 'ON' : 'OFF'}*.`);
  }),
  cmd('premiumlist', ['premlist'], 'Premium users list', async (ctx) => {
    const rows = Object.entries(loadSettings().premium).filter(([, exp]) => exp > Date.now());
    if (!rows.length) return ctx.reply('👑 No premium users yet. Add one: .addpremium @user 30');
    return ctx.reply(`👑 *Premium Users*\n${rows.map(([jid, exp]) => `• @${numberOf(jid)} — until ${new Date(exp).toDateString()}`).join('\n')}`,
      { mentions: rows.map(([jid]) => jid) });
  }),
  cmd('addpremium', ['addprem'], 'Give premium for N days', async (ctx) => {
    const [target] = targetJids(ctx);
    const nums = ctx.args.filter((a) => /^\d+$/.test(a)).map((a) => parseInt(a, 10)); const days = nums[0] || 30; const count = Math.min(Math.max(nums[1] || 1, 1), 50);
    if (!target) return ctx.reply('Usage: .addpremium @user 30');
    const base = Math.max(Date.now(), loadSettings().premium[target] || 0);
    loadSettings().premium[target] = base + days * 86400000;
    saveSettings();
    return ctx.reply(`👑 @${numberOf(target)} is now premium for *${days} days*.`, { mentions: [target] });
  }),
  cmd('delpremium', ['delprem', 'removepremium'], 'Remove premium', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('Usage: .delpremium @user');
    delete loadSettings().premium[target];
    saveSettings();
    return ctx.reply(`✅ Premium removed for @${numberOf(target)}.`, { mentions: [target] });
  }),
  cmd('ban', ['banuser'], 'Ban a user from the bot', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('Usage: .ban @user');
    if (numberOf(target) === config.ownerNumber) return ctx.reply('👑 The owner cannot be banned.');
    const s = loadSettings();
    if (!s.banned.includes(target)) s.banned.push(target);
    saveSettings();
    return ctx.reply(`🚫 @${numberOf(target)} is banned from using the bot.`, { mentions: [target] });
  }),
  cmd('unban', ['unbanuser'], 'Unban a user from the bot', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('Usage: .unban @user');
    const s = loadSettings();
    s.banned = s.banned.filter((j) => j !== target);
    saveSettings();
    return ctx.reply(`✅ @${numberOf(target)} is unbanned.`, { mentions: [target] });
  }),
  cmd('blocklist', ['banlist', 'banned'], 'List banned users', async (ctx) => {
    const banned = loadSettings().banned;
    if (!banned.length) return ctx.reply('🚫 No banned users.');
    return ctx.reply(`🚫 *Banned Users*\n${banned.map((j) => `• @${numberOf(j)}`).join('\n')}`, { mentions: banned });
  }),
  cmd('stats', ['botstats'], 'Bot statistics', async (ctx) => {
    const s = loadSettings();
    return ctx.reply(`📊 *${s.botName || config.botName} Stats*
⏱️ Uptime: ${formatUptime(Date.now() - ctx.startedAt)}
🤖 Commands used: ${s.stats.commands}
👥 Groups tracked: ${Object.keys(s.groups).length}
👤 Users tracked: ${Object.keys(s.users).length}
👑 Premium users: ${Object.values(s.premium).filter((e) => e > Date.now()).length}
🚫 Banned users: ${s.banned.length}
🔖 Mode: ${s.mode || config.mode}`);
  }),
  cmd('setbotname', ['botname'], 'Change bot display name', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .setbotname NBA JASPER BOT');
    ctx.settings.botName = ctx.text.slice(0, 40);
    saveSettings();
    return ctx.reply(`✅ Bot name changed to *${ctx.settings.botName}*.`);
  }, true),
  cmd('setownername', ['ownername'], 'Change owner display name for this bot', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .setownername Your Name');
    ctx.settings.ownerName = ctx.text.slice(0, 40);
    saveSettings();
    return ctx.reply(`✅ Owner name changed to *${ctx.settings.ownerName}*.`);
  }, true),
  cmd('setprefix', ['prefix'], 'Change command prefix', async (ctx) => {
    const v = (ctx.args[0] || '').trim();
    if (!v || v.length > 2) return ctx.reply('Usage: .setprefix !  (1-2 characters)');
    ctx.settings.prefix = v;
    saveSettings();
    return ctx.reply(`✅ Prefix changed to *${v}* — try ${v}menu`);
  }),

  cmd('gencode', ['genpremium', 'premiumcode'], 'Generate a one-time premium activation code', async (ctx) => {
    const days = parseInt(ctx.args[0], 10);
    if (!days || days <= 0) return ctx.reply('Usage: .gencode 30  (days of premium; use 36500 for lifetime)');
    const { randomBytes } = await import('node:crypto');
    const part = () => randomBytes(2).toString('hex').toUpperCase();
    const code = `NBA-${part()}-${part()}`;
    loadSettings().premiumCodes[code] = { days, createdAt: Date.now() };
    saveSettings();
    return ctx.reply(`👑 *Premium activation code* (${days >= 36500 ? 'lifetime' : days + ' days'}):\n\`\`\`${code}\`\`\`\nSend it to the buyer. They activate with: .redeem ${code}\nOne-time use only.`);
  }),
];
