import { groupSettings, saveSettings } from '../lib/settings.js';
import { numberOf } from '../lib/utils.js';

const cmd = (name, aliases, desc, run, opts = {}) => ({ name, aliases, category: 'GROUP', desc, run, groupOnly: true, ...opts });

async function meta(ctx) {
  return ctx.sock.groupMetadata(ctx.jid);
}
function adminsOf(m) {
  return m.participants.filter((p) => p.admin).map((p) => p.id);
}
async function requireAdmin(ctx) {
  const m = await meta(ctx);
  const admins = adminsOf(m);
  const botId = ctx.sock.user?.id?.replace(/:\d+@/, '@');
  if (!admins.includes(botId)) { await ctx.reply('⚠️ Make bot admin first before I fit do that.'); return null; }
  if (!ctx.isOwner && !admins.includes(ctx.sender)) { await ctx.reply('⚠️ Na only group admin fit use this command.'); return null; }
  return m;
}
function targetOf(ctx) {
  const mentioned = ctx.msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (mentioned.length) return mentioned;
  if (quoted) return [quoted];
  const num = (ctx.args[0] || '').replace(/\D/g, '');
  return num ? [`${num}@s.whatsapp.net`] : [];
}

export default [
  cmd('groupinfo', ['ginfo', 'infogc'], 'Group info', async (ctx) => {
    const m = await meta(ctx);
    return ctx.reply(`👥 *${m.subject}*\n🆔 ${m.id}\n👤 Members: ${m.participants.length}\n👑 Admins: ${adminsOf(m).length}\n📝 ${m.desc || 'No description'}`);
  }),
  cmd('admins', ['staff', 'listadmin'], 'List group admins', async (ctx) => {
    const m = await meta(ctx);
    const admins = adminsOf(m);
    return ctx.reply(`👑 *Group Admins*\n${admins.map((a) => `• @${numberOf(a)}`).join('\n')}`, { mentions: admins });
  }),
  cmd('tagall', ['all', 'everyone'], 'Tag everybody (admin)', async (ctx) => {
    const m = await requireAdmin(ctx); if (!m) return;
    const ids = m.participants.map((p) => p.id);
    return ctx.reply(`📢 *${ctx.text || 'Attention everybody!'}*\n\n${ids.map((i) => `@${numberOf(i)}`).join(' ')}`, { mentions: ids });
  }),
  cmd('hidetag', ['htag', 'tag'], 'Hidden tag all (admin)', async (ctx) => {
    const m = await requireAdmin(ctx); if (!m) return;
    const ids = m.participants.map((p) => p.id);
    return ctx.reply(ctx.text || '📢', { mentions: ids });
  }),
  cmd('promote', [], 'Make member admin (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag person: .promote @user');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'promote');
    return ctx.reply(`✅ Promoted: ${t.map((i) => '@' + numberOf(i)).join(' ')}`, { mentions: t });
  }),
  cmd('demote', [], 'Remove admin (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag person: .demote @user');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'demote');
    return ctx.reply(`✅ Demoted: ${t.map((i) => '@' + numberOf(i)).join(' ')}`, { mentions: t });
  }),
  cmd('kick', ['remove'], 'Remove member (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag person: .kick @user');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'remove');
    return ctx.reply(`✅ Removed: ${t.map((i) => '@' + numberOf(i)).join(' ')}`, { mentions: t });
  }),
  cmd('grouplink', ['linkgc', 'gclink'], 'Group invite link (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const code = await ctx.sock.groupInviteCode(ctx.jid);
    return ctx.reply(`🔗 https://chat.whatsapp.com/${code}`);
  }),
  cmd('antilink', [], 'Anti-link on/off (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antilink = true; else if (v === 'off') g.antilink = false;
    else return ctx.reply(`🔗 Antilink na *${g.antilink ? 'ON' : 'OFF'}*. Use .antilink on/off`);
    saveSettings();
    return ctx.reply(`🔗 Antilink don turn *${g.antilink ? 'ON' : 'OFF'}*.`);
  }),
  cmd('welcome', [], 'Welcome message on/off (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') { g.welcome = true; g.goodbye = true; }
    else if (v === 'off') { g.welcome = false; g.goodbye = false; }
    else return ctx.reply(`👋 Welcome na *${g.welcome ? 'ON' : 'OFF'}*. Use .welcome on/off`);
    saveSettings();
    return ctx.reply(`👋 Welcome/goodbye don turn *${g.welcome ? 'ON' : 'OFF'}*.`);
  }),
];
