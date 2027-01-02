import { saveSettings, loadSettings, isPremium } from '../lib/settings.js';
import { numberOf, targetJids, formatUptime } from '../lib/utils.js';
import { config } from '../config.js';
import { presenceToggle } from '../lib/presence.js';
import { addSudo, removeSudo, sudoList, findSudo, parsePhoneInput, pnJid, normalizeJid, SUDO_CAP } from '../lib/sudo.js';

const cmd = (name, aliases, desc, run, premium = false, opts = {}) => ({ name, aliases, category: 'OWNER', desc, run, ownerOnly: true, premium, ...opts });
const sudoOk = { sudoAllowed: true }; // default-deny: only these owner commands work for sudo

const toggle = (key, label, emoji) => async (ctx) => {
  const v = (ctx.args[0] || '').toLowerCase();
  if (v === 'on') ctx.settings[key] = true;
  else if (v === 'off') ctx.settings[key] = false;
  else return ctx.reply(`${emoji} ${label} is *${ctx.settings[key] ? 'ON' : 'OFF'}*. Use .${key} on/off`);
  saveSettings();
  return ctx.reply(`${emoji} ${label} is now *${ctx.settings[key] ? 'ON' : 'OFF'}*.`);
};

const commands = [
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
    if (numberOf(target) === String(ctx.ownerNumber)) return ctx.reply('👑 The owner cannot be banned.');
    if (ctx.isSudo && (target === ctx.sender || findSudo(loadSettings(), { pn: normalizeJid(target)?.endsWith('@s.whatsapp.net') ? target : null, lid: normalizeJid(target)?.endsWith('@lid') ? target : null }))) return ctx.reply('🛡️ Sudo users cannot ban themselves or another sudo user. Ask the owner.');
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

  cmd('setsudo', ['addsudo', 'sudo'], 'Add a sudo helper: .setsudo @user or .setsudo 2348012345678 (owner only)', async (ctx) => {
    const target = await resolveSudoTarget(ctx);
    if (!target) return ctx.reply('Usage: .setsudo @user  — or  .setsudo 2348012345678\nSudo helpers can manage the bot in private mode, but cannot use premium, premium codes, mode, restart or owner identity settings.');
    if (target.pn === pnJid(ctx.ownerNumber)) return ctx.reply('👑 You are already the owner. Sudo is for a trusted helper.');
    const res = addSudo(loadSettings(), { ...target, ownerNumber: ctx.ownerNumber });
    if (!res.ok && res.reason === 'duplicate') { saveSettings(); return ctx.reply(`🛡️ @${numberOf(res.entry.pn || res.entry.lid)} is already a sudo user.`, { mentions: [res.entry.pn || res.entry.lid] }); }
    if (!res.ok && res.reason === 'cap') return ctx.reply(`🛡️ Sudo limit reached (${SUDO_CAP}). Remove one first: .delsudo @user`);
    if (!res.ok) return ctx.reply('⚠️ I could not resolve that person. Tag them in a group, reply to their message, or use their full number: .setsudo 2348012345678');
    saveSettings();
    const who = res.entry.pn || res.entry.lid;
    return ctx.reply(`🛡️ @${numberOf(who)} is now a *sudo user* for this bot.\nThey can use the bot in private mode and help with settings, ban/unban, stats and orders.\nThey cannot use premium commands, generate premium codes, change mode/owner/bot name, restart, or add other sudo users.`, { mentions: [who] });
  }),
  cmd('delsudo', ['removesudo', 'unsudo'], 'Remove a sudo helper: .delsudo @user (owner only)', async (ctx) => {
    const target = await resolveSudoTarget(ctx);
    if (!target) return ctx.reply('Usage: .delsudo @user  — or  .delsudo 2348012345678');
    const removed = removeSudo(loadSettings(), target);
    if (!removed) return ctx.reply('🛡️ That person is not a sudo user. See .listsudo');
    saveSettings();
    const who = removed.pn || removed.lid;
    return ctx.reply(`✅ @${numberOf(who)} is no longer a sudo user.`, { mentions: [who] });
  }),
  cmd('listsudo', ['sudolist', 'sudos'], 'List sudo helpers (owner only)', async (ctx) => {
    const rows = sudoList(loadSettings());
    if (!rows.length) return ctx.reply('🛡️ No sudo users yet. Add a trusted helper: .setsudo @user');
    return ctx.reply(`🛡️ *Sudo Users (${rows.length}/${SUDO_CAP})*\n${rows.map((u) => `• @${numberOf(u.pn || u.lid)}`).join('\n')}\n\nRemove: .delsudo @user`, { mentions: rows.map((u) => u.pn || u.lid) });
  }),
  cmd('sudolog', ['sudoaudit'], 'Recent sudo actions (owner only)', async (ctx) => {
    const rows = (loadSettings().sudoAuditLog || []).slice(-20).reverse();
    if (!rows.length) return ctx.reply('🛡️ No sudo actions recorded yet.');
    return ctx.reply(`🛡️ *Recent Sudo Actions*\n${rows.map((r) => `• ${new Date(r.at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos' })} — @${numberOf(r.actor || '')} .${r.command} (${r.result})`).join('\n')}`, { mentions: rows.map((r) => r.actor).filter(Boolean) });
  }),
];

// Default-deny sudo permissions: only these owner commands may be run by a
// sudo helper. Mode, restart, premium, identity, anti-delete, broadcast and
// sudo management stay owner-only.
const SUDO_ALLOWED = new Set(['autoread', 'autotyping', 'anticall', 'settings', 'autoreply', 'ban', 'unban', 'blocklist', 'stats']);
for (const c of commands) if (SUDO_ALLOWED.has(c.name)) c.sudoAllowed = true;

// Resolve a .setsudo/.delsudo target from a mention, a quoted message, or a
// typed phone number. Mentions/quotes only pick the target; the owner's own
// authenticated identity is what authorizes the command.
async function resolveSudoTarget(ctx) {
  const [mentioned] = targetJids(ctx);
  let pn = null; let lid = null;
  const typed = ctx.args.map(parsePhoneInput).find(Boolean);
  if (mentioned && normalizeJid(mentioned)) {
    if (mentioned.endsWith('@lid')) lid = normalizeJid(mentioned);
    else pn = normalizeJid(mentioned);
  } else if (typed) {
    pn = pnJid(typed);
  } else {
    return null;
  }
  // Best-effort LID/PN mapping so the helper is recognized in groups and DMs.
  try {
    const map = ctx.sock?.signalRepository?.lidMapping;
    if (map && pn && !lid && map.getLIDForPN) lid = normalizeJid(await map.getLIDForPN(pn));
    if (map && lid && !pn && map.getPNForLID) pn = normalizeJid(await map.getPNForLID(lid));
  } catch { /* mapping is optional; matching still works on the known side */ }
  return { pn, lid };
}

export default commands;
