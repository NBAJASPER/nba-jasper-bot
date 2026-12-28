import { groupSettings, saveSettings } from '../lib/settings.js';
import { numberOf, targetJids } from '../lib/utils.js';
import { config } from '../config.js';
import { getGroupMetadata } from '../lib/groupmeta.js';
import { taggedMention } from '../lib/adminbadge.js';

const cmd = (name, aliases, desc, run, opts = {}) => ({ name, aliases, category: 'GROUP', desc, run, groupOnly: true, ...opts });

async function meta(ctx) {
  return getGroupMetadata(ctx.sock, ctx.jid);
}
function adminsOf(m) {
  return m.participants.filter((p) => p.admin).map((p) => p.id);
}
async function requireAdmin(ctx) {
  const m = await meta(ctx);
  const admins = adminsOf(m);
  const botId = ctx.sock.user?.id?.replace(/:\d+@/, '@');
  if (!admins.includes(botId)) { await ctx.reply('⚠️ Make the bot an admin first before I can do that.'); return null; }
  if (!ctx.isOwner && !admins.includes(ctx.sender)) { await ctx.reply('⚠️ Only a group admin can use this command.'); return null; }
  return m;
}
const targetOf = targetJids;
// Admin/owner check that does not require the bot itself to be admin
// (the parent guard can still warn; delete/kick need bot admin).
async function requireSenderAdmin(ctx) {
  if (ctx.isOwner) return true;
  const m = await meta(ctx);
  if (!adminsOf(m).includes(ctx.sender)) {
    await ctx.reply('⚠️ Only a group admin can use this command.');
    return false;
  }
  return true;
}

export default [
  cmd('groupinfo', ['ginfo', 'infogc'], 'Group info', async (ctx) => {
    const m = await meta(ctx);
    return ctx.reply(`👥 *${m.subject}*\n🆔 ${m.id}\n👤 Members: ${m.participants.length}\n👑 Admins: ${adminsOf(m).length}\n📝 ${m.desc || 'No description'}`);
  }),
  cmd('admins', ['staff', 'listadmin'], 'List group admins', async (ctx) => {
    const m = await meta(ctx);
    const admins = adminsOf(m);
    const badgeOn = groupSettings(ctx.jid).adminbadge;
    return ctx.reply(`👑 *Group Admins*\n${admins.map((a) => `• ${taggedMention(a, m, badgeOn, numberOf)}`).join('\n')}`, { mentions: admins });
  }),
  cmd('adminbadge', ['adminbadges'], 'Admin badges on/off, default ON (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.adminbadge = true; else if (v === 'off') g.adminbadge = false;
    else if (v === 'status' || v === '') {
      return ctx.reply(`🏅 Admin badge is *${g.adminbadge ? 'ON' : 'OFF'}*. Use .adminbadge on/off\nWhen ON, the group creator gets 👑 and admins get 🛡️ after their tag in bot messages (welcome, .online, .admins, warnings, .groupstats).`);
    } else return ctx.reply('Use .adminbadge on/off/status');
    saveSettings();
    return ctx.reply(g.adminbadge
      ? '🏅 Admin badge is now *ON*. Group creator 👑, admins 🛡️ in bot messages.'
      : '🏅 Admin badge is now *OFF*. Admin tags will be plain.');
  }),
  cmd('tagall', ['all', 'everyone'], 'Tag everyone (admin)', async (ctx) => {
    const m = await requireAdmin(ctx); if (!m) return;
    const ids = m.participants.map((p) => p.id);
    return ctx.reply(`📢 *${ctx.text || 'Attention everyone!'}*\n\n${ids.map((i) => `@${numberOf(i)}`).join(' ')}`, { mentions: ids });
  }),
  cmd('hidetag', ['htag', 'tag'], 'Hidden tag for everyone (admin)', async (ctx) => {
    const m = await requireAdmin(ctx); if (!m) return;
    const ids = m.participants.map((p) => p.id);
    return ctx.reply(ctx.text || '📢', { mentions: ids });
  }),
  cmd('promote', [], 'Make a member an admin (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag a person: .promote @user');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'promote');
    return ctx.reply(`✅ Promoted: ${t.map((i) => '@' + numberOf(i)).join(' ')}`, { mentions: t });
  }),
  cmd('demote', [], 'Remove admin rights (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag a person: .demote @user');
    await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'demote');
    return ctx.reply(`✅ Demoted: ${t.map((i) => '@' + numberOf(i)).join(' ')}`, { mentions: t });
  }),
  cmd('kick', ['remove'], 'Remove a member (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const t = targetOf(ctx); if (!t.length) return ctx.reply('Tag a person: .kick @user');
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
    else return ctx.reply(`🔗 Antilink is *${g.antilink ? 'ON' : 'OFF'}*. Use .antilink on/off`);
    saveSettings();
    return ctx.reply(`🔗 Antilink is now *${g.antilink ? 'ON' : 'OFF'}*.`);
  }),
  cmd('welcome', [], 'Welcome message on/off, default ON (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.welcome = true;
    else if (v === 'off') g.welcome = false;
    else return ctx.reply(`👋 Welcome is *${g.welcome ? 'ON' : 'OFF'}*. Use .welcome on/off`);
    saveSettings();
    return ctx.reply(`👋 Welcome is now *${g.welcome ? 'ON' : 'OFF'}*.`);
  }),

  cmd('antispam', [], 'Anti-spam flood protection on/off (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antispam = true; else if (v === 'off') g.antispam = false;
    else return ctx.reply(`🛡️ Antispam is *${g.antispam ? 'ON' : 'OFF'}*. Use .antispam on/off`);
    saveSettings();
    return ctx.reply(`🛡️ Antispam is now *${g.antispam ? 'ON' : 'OFF'}*.`);
  }),
  cmd('antibadword', ['antibad'], 'Anti-bad-word filter on/off (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antibadword = true; else if (v === 'off') g.antibadword = false;
    else return ctx.reply(`🤬 Antibadword is *${g.antibadword ? 'ON' : 'OFF'}*. Use .antibadword on/off`);
    saveSettings();
    return ctx.reply(`🤬 Antibadword is now *${g.antibadword ? 'ON' : 'OFF'}*.`);
  }),
  cmd('antiparentabuse', ['antiparent', 'parentguard'], 'Anti-parent-abuse guard on/off, 3 warns = kick (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antiparentabuse = true; else if (v === 'off') g.antiparentabuse = false;
    else return ctx.reply(`🛡️ Anti-parent-abuse is *${g.antiparentabuse ? 'ON' : 'OFF'}*. Use .antiparentabuse on/off\nWhen ON, anyone who abuses another person's parents gets a warning. 3 warnings = removal.`);
    saveSettings();
    return ctx.reply(g.antiparentabuse
      ? '🛡️ Anti-parent-abuse is now *ON*. Abusing someone\'s parents earns a warning — 3 warnings and the member is removed. Make the bot a group admin so it can delete messages and remove offenders.'
      : '🛡️ Anti-parent-abuse is now *OFF*.');
  }),
  cmd('parentwarns', ['parentwarnings'], 'Show parent-abuse warnings for a member', async (ctx) => {
    const [target] = targetOf(ctx);
    const who = target || ctx.sender;
    const count = groupSettings(ctx.jid).parentWarnings?.[who] || 0;
    return ctx.reply(`⚠️ @${numberOf(who)} has *${count}/3* parent-abuse warnings.`, { mentions: [who] });
  }),
  cmd('resetparentwarn', ['clearparentwarn'], 'Reset parent-abuse warnings (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const [target] = targetOf(ctx);
    if (!target) return ctx.reply('Tag a person: .resetparentwarn @user');
    const g = groupSettings(ctx.jid);
    g.parentWarnings ||= {};
    delete g.parentWarnings[target];
    saveSettings();
    return ctx.reply(`✅ Parent-abuse warnings reset for @${numberOf(target)}.`, { mentions: [target] });
  }),
  cmd('antifight', ['anticalm'], 'Anti-fight calm guard on/off, default ON (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antifight = true; else if (v === 'off') g.antifight = false;
    else if (v === 'status' || v === '') {
      return ctx.reply(`🕊️ Anti-fight is *${g.antifight ? 'ON' : 'OFF'}*. Use .antifight on/off\nWhen ON, if members start insulting each other the bot calms them down; if it continues, only admins can send messages for 5 minutes.`);
    } else return ctx.reply('Use .antifight on/off/status');
    saveSettings();
    return ctx.reply(g.antifight
      ? '🕊️ Anti-fight is now *ON*. If members start insulting each other, the bot will calm them down; if it continues, only admins can send messages for 5 minutes. Make the bot a group admin so it can mute the group.'
      : '🕊️ Anti-fight is now *OFF*.');
  }),
  cmd('goodbye', [], 'Goodbye message on/off, default ON (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.goodbye = true; else if (v === 'off') g.goodbye = false;
    else return ctx.reply(`👋 Goodbye is *${g.goodbye ? 'ON' : 'OFF'}*. Use .goodbye on/off`);
    saveSettings();
    return ctx.reply(`👋 Goodbye is now *${g.goodbye ? 'ON' : 'OFF'}*.`);
  }),
  cmd('setwelcome', [], 'Set custom welcome text (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    if (!ctx.text) return ctx.reply('Usage: .setwelcome Welcome @user to @group! Read the rules.');
    const g = groupSettings(ctx.jid);
    g.welcomeText = ctx.text; g.welcome = true;
    saveSettings();
    return ctx.reply('✅ Welcome text saved. Placeholders: @user and @group.');
  }),
  cmd('setgoodbye', [], 'Set custom goodbye text (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    if (!ctx.text) return ctx.reply('Usage: .setgoodbye Goodbye @user, we will miss you!');
    const g = groupSettings(ctx.jid);
    g.goodbyeText = ctx.text; g.goodbye = true;
    saveSettings();
    return ctx.reply('✅ Goodbye text saved. Placeholders: @user and @group.');
  }),
  cmd('warn', [], 'Warn a member, 3 warns = kick (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const [target] = targetOf(ctx);
    if (!target) return ctx.reply('Tag a person: .warn @user');
    if (numberOf(target) === config.ownerNumber) return ctx.reply('👑 The owner cannot be warned.');
    const g = groupSettings(ctx.jid);
    g.warnings[target] = (g.warnings[target] || 0) + 1;
    const count = g.warnings[target];
    saveSettings();
    if (count >= 3) {
      delete g.warnings[target];
      saveSettings();
      try { await ctx.sock.groupParticipantsUpdate(ctx.jid, [target], 'remove'); } catch { /* ignore */ }
      return ctx.reply(`🚫 @${numberOf(target)} reached 3 warnings and has been removed.`, { mentions: [target] });
    }
    return ctx.reply(`⚠️ @${numberOf(target)} warning *${count}/3*. Be careful.`, { mentions: [target] });
  }),
  cmd('warnings', ['warns'], 'Show warnings for a member', async (ctx) => {
    const [target] = targetOf(ctx);
    const who = target || ctx.sender;
    const count = groupSettings(ctx.jid).warnings[who] || 0;
    return ctx.reply(`⚠️ @${numberOf(who)} has *${count}/3* warnings.`, { mentions: [who] });
  }),
  cmd('resetwarn', ['clearwarn'], 'Reset warnings (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const [target] = targetOf(ctx);
    if (!target) return ctx.reply('Tag a person: .resetwarn @user');
    delete groupSettings(ctx.jid).warnings[target];
    saveSettings();
    return ctx.reply(`✅ Warnings reset for @${numberOf(target)}.`, { mentions: [target] });
  }),
  cmd('groupstats', ['gstats'], 'Group statistics', async (ctx) => {
    const m = await meta(ctx);
    const g = groupSettings(ctx.jid);
    const warned = Object.keys(g.warnings).length;
    const admins = adminsOf(m);
    return ctx.reply(`📊 *${m.subject}*
👤 Members: ${m.participants.length}
👑 Admins (${admins.length}): ${admins.map((a) => taggedMention(a, m, g.adminbadge, numberOf)).join(' ')}
🏅 Admin badge: ${g.adminbadge ? 'ON' : 'OFF'}
🔗 Antilink: ${g.antilink ? 'ON' : 'OFF'} · 🛡️ Antispam: ${g.antispam ? 'ON' : 'OFF'} · 🤬 Antibadword: ${g.antibadword ? 'ON' : 'OFF'} · 👨‍👩‍👧 Anti-parent-abuse: ${g.antiparentabuse ? 'ON' : 'OFF'} · 🕊️ Anti-fight: ${g.antifight ? 'ON' : 'OFF'}
👋 Welcome: ${g.welcome ? 'ON' : 'OFF'} · Goodbye: ${g.goodbye ? 'ON' : 'OFF'}
⚠️ Members with warnings: ${warned}`, { mentions: admins });
  }),
  cmd('mute', ['close'], 'Only admins can send messages (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement');
    return ctx.reply('🔇 Group muted — only admins can send messages now.');
  }),
  cmd('unmute', ['open'], 'Everyone can send messages (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement');
    return ctx.reply('🔊 Group unmuted — everyone can send messages.');
  }),
  cmd('setgname', ['setnamegc'], 'Change group name (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    if (!ctx.text) return ctx.reply('Usage: .setgname New Group Name');
    await ctx.sock.groupUpdateSubject(ctx.jid, ctx.text.slice(0, 100));
    return ctx.reply(`✅ Group name changed to *${ctx.text}*`);
  }),
  cmd('setgdesc', ['setdesc'], 'Change group description (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    if (!ctx.text) return ctx.reply('Usage: .setgdesc Welcome to our gaming group!');
    await ctx.sock.groupUpdateDescription(ctx.jid, ctx.text.slice(0, 512));
    return ctx.reply('✅ Group description updated.');
  }),
  cmd('resetlink', ['revoke'], 'Reset group invite link (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const code = await ctx.sock.groupRevokeInvite(ctx.jid);
    return ctx.reply(`🔗 New invite link: https://chat.whatsapp.com/${code}`);
  }),
];
