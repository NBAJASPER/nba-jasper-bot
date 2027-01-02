import { groupSettings, saveSettings, loadSettings } from '../lib/settings.js';
import { numberOf, targetJids } from '../lib/utils.js';
import { config } from '../config.js';
import { getGroupMetadata } from '../lib/groupmeta.js';
import { taggedMention } from '../lib/adminbadge.js';
import {
  RANK_TIERS, recordMember, setJoinDate, memberRankInfo, formatRank, topMembers,
} from '../lib/memberrank.js';
import {
  MEMBER_TAG_MAX, NATIVE_TAG_UNSUPPORTED, truncateLabel, rankLabel,
  ownJid, botIsAdmin, memberTagState, applyMemberTag,
} from '../lib/membertag.js';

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

// Native member tags are SELF-ONLY: the bot can only set the tag/badge
// next to its own paired account's name, never another member's. So
// .ranktag/.settag/.deltag are owner-only — each member sets their own
// tag, or pairs their own bot and sets it there.
async function requireTagOwner(ctx) {
  if (ctx.isOwner) return true;
  await ctx.reply('🏷️ Member tags are self-only on WhatsApp: this bot can only set the tag next to its own account\'s name. Set your own tag in the group, or pair your own bot and use .ranktag there.');
  return false;
}

// The bot account's own tenure-rank info in this group (records it first).
function ownRankInfo(ctx, g) {
  const own = ownJid(ctx.sock) || ctx.sender;
  const { created } = recordMember(g, own);
  if (created) saveSettings();
  return { own, info: memberRankInfo(g, own) };
}

// Native badge should show only when .adminbadge is ON and the bot
// account actually is a group admin (WhatsApp shows it for admins only).
async function nativeBadgeWanted(ctx, g) {
  if (!g.adminbadge) return false;
  try { return botIsAdmin(await meta(ctx), ctx.sock); } catch { return false; }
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
  cmd('adminbadge', ['adminbadges'], 'Admin badge on/off: native tag next to name + bot lists, default ON (admin)', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const t = memberTagState(g);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'status' || v === '') {
      const { info } = ownRankInfo(ctx, g);
      return ctx.reply(`🏅 Admin badge is *${g.adminbadge ? 'ON' : 'OFF'}*. Use .adminbadge on/off
🏷️ Native tag next to the bot account's name: ${t.label ? `*${t.label}*` : 'none'}${t.showAdminBadge ? ' + Admin badge' : ''} · Rank tag: *${t.rankTag ? 'ON' : 'OFF'}*${info ? ` (${rankLabel(info)})` : ''}
When ON, the group creator gets 👑 and admins get 🛡️ after their tag in bot messages (welcome, .online, .admins, warnings, .groupstats), and the bot account shows WhatsApp's native Admin badge next to its name when it is a group admin. Member tags are self-only: the bot can only set its own account's tag, never another member's.`);
    }
    if (v !== 'on' && v !== 'off') return ctx.reply('Use .adminbadge on/off/status');
    g.adminbadge = v === 'on';
    saveSettings();
    // Sync the native WhatsApp Admin badge for the bot's OWN account,
    // preserving its current/custom/rank label.
    const { info } = ownRankInfo(ctx, g);
    const showAdminBadge = g.adminbadge ? await nativeBadgeWanted(ctx, g) : false;
    const res = await applyMemberTag(ctx.sock, ctx.jid, g, { showAdminBadge, info });
    if (res.ok) saveSettings();
    const head = g.adminbadge
      ? '🏅 Admin badge is now *ON*. Group creator 👑, admins 🛡️ in bot messages.'
      : '🏅 Admin badge is now *OFF*. Admin tags in bot messages will be plain.';
    if (!res.ok && res.reason === 'unsupported') return ctx.reply(`${head}\n${NATIVE_TAG_UNSUPPORTED}`);
    if (!res.ok) return ctx.reply(`${head}\n⚠️ WhatsApp did not accept the native member-tag update, so the badge next to the bot account's name was not changed.`);
    if (g.adminbadge && !showAdminBadge) {
      return ctx.reply(`${head}\n🏷️ Native Admin badge will show next to the bot account's name once it is a group admin${res.label ? ` (tag kept: *${res.label}*)` : ''}.`);
    }
    return ctx.reply(`${head}\n🏷️ Native Admin badge ${showAdminBadge ? 'shown' : 'hidden'} next to the bot account's name${res.label ? ` (tag kept: *${res.label}*)` : ''}.`);
  }),
  cmd('ranktag', ['rankbadge', 'membertag'], 'Show your tenure rank as native tag next to your name on/off/status (owner)', async (ctx) => {
    if (!(await requireTagOwner(ctx))) return;
    const g = groupSettings(ctx.jid);
    const t = memberTagState(g);
    const v = (ctx.args[0] || '').toLowerCase();
    const { info } = ownRankInfo(ctx, g);
    if (v === 'status' || v === '') {
      return ctx.reply(`🏷️ Rank tag is *${t.rankTag ? 'ON' : 'OFF'}*. Use .ranktag on/off
Your rank here: *${rankLabel(info)}* (${info.days} day${info.days === 1 ? '' : 's'} in this group)
Tag next to your name: ${t.label ? `*${t.label}*` : 'none'}${t.showAdminBadge ? ' + Admin badge' : ''}
Member tags are self-only: this sets the tag for the bot's own paired account only. Other members set their own tag, or pair their own bot and use .ranktag there.`);
    }
    if (v !== 'on' && v !== 'off') return ctx.reply('Use .ranktag on/off/status');
    if (v === 'on') {
      t.rankTag = true;
      t.customLabel = ''; // rank label takes over from any custom tag
      saveSettings();
      const res = await applyMemberTag(ctx.sock, ctx.jid, g, {
        label: rankLabel(info),
        showAdminBadge: await nativeBadgeWanted(ctx, g),
        info,
      });
      if (res.ok) saveSettings();
      if (!res.ok && res.reason === 'unsupported') return ctx.reply(`🏷️ Rank tag is *ON* (${rankLabel(info)}), and it will update when your rank changes.\n${NATIVE_TAG_UNSUPPORTED}`);
      if (!res.ok) return ctx.reply(`🏷️ Rank tag is *ON* (${rankLabel(info)}).\n⚠️ WhatsApp did not accept the native member-tag update, so the tag next to your name was not changed.`);
      return ctx.reply(`🏷️ Rank tag is now *ON*: *${res.label}* now shows next to your name in this group${res.showAdminBadge ? ' with the Admin badge' : ''}. It updates automatically when your rank changes.`);
    }
    t.rankTag = false;
    t.rankTier = '';
    saveSettings();
    const res = await applyMemberTag(ctx.sock, ctx.jid, g, {
      label: t.customLabel || '',
      showAdminBadge: await nativeBadgeWanted(ctx, g),
    });
    if (res.ok) saveSettings();
    if (!res.ok && res.reason === 'unsupported') return ctx.reply(`🏷️ Rank tag is *OFF*.\n${NATIVE_TAG_UNSUPPORTED}`);
    if (!res.ok) return ctx.reply('🏷️ Rank tag is *OFF*.\n⚠️ WhatsApp did not accept the native member-tag update, so the tag next to your name was not changed.');
    return ctx.reply(`🏷️ Rank tag is now *OFF*.${res.label ? ` Tag kept: *${res.label}*.` : ' The tag next to your name was removed.'}${res.showAdminBadge ? ' Admin badge kept.' : ''}`);
  }),
  cmd('settag', ['customtag'], 'Set your own native member tag next to your name, max 30 chars (owner): .settag Legend', async (ctx) => {
    if (!(await requireTagOwner(ctx))) return;
    if (!ctx.text) return ctx.reply(`Usage: .settag <text> (max ${MEMBER_TAG_MAX} characters, e.g. .settag 🏆 Legend)\nMember tags are self-only: this sets the tag next to the bot account's own name.`);
    const g = groupSettings(ctx.jid);
    const t = memberTagState(g);
    const label = truncateLabel(ctx.text);
    t.customLabel = label;
    t.rankTag = false; // custom tag takes over from the rank tag
    t.rankTier = '';
    saveSettings();
    const res = await applyMemberTag(ctx.sock, ctx.jid, g, {
      label,
      showAdminBadge: await nativeBadgeWanted(ctx, g),
    });
    if (res.ok) saveSettings();
    if (!res.ok && res.reason === 'unsupported') return ctx.reply(`🏷️ Custom tag saved: *${label}*.\n${NATIVE_TAG_UNSUPPORTED}`);
    if (!res.ok) return ctx.reply(`🏷️ Custom tag saved: *${label}*.\n⚠️ WhatsApp did not accept the native member-tag update, so the tag next to your name was not changed.`);
    return ctx.reply(`🏷️ Tag set: *${res.label}* now shows next to your name in this group${res.showAdminBadge ? ' with the Admin badge' : ''}.`);
  }),
  cmd('deltag', ['removetag', 'cleartag'], 'Remove your own native member tag (owner)', async (ctx) => {
    if (!(await requireTagOwner(ctx))) return;
    const g = groupSettings(ctx.jid);
    const t = memberTagState(g);
    t.customLabel = '';
    t.rankTag = false;
    t.rankTier = '';
    saveSettings();
    const res = await applyMemberTag(ctx.sock, ctx.jid, g, {
      label: '',
      showAdminBadge: await nativeBadgeWanted(ctx, g),
    });
    if (res.ok) saveSettings();
    if (!res.ok && res.reason === 'unsupported') return ctx.reply(`🏷️ Tag cleared.\n${NATIVE_TAG_UNSUPPORTED}`);
    if (!res.ok) return ctx.reply('🏷️ Tag cleared.\n⚠️ WhatsApp did not accept the native member-tag update, so the tag next to your name was not changed.');
    return ctx.reply(`🏷️ Tag removed from next to your name.${res.showAdminBadge ? ' Admin badge kept.' : ''}`);
  }),
  cmd('myrank', ['grank', 'memberrank'], 'Your group rank by how long you have been here (.rank @user in a group)', async (ctx) => {
    const g = groupSettings(ctx.jid);
    const [target] = targetOf(ctx);
    const who = target || ctx.sender;
    const { created } = recordMember(g, who);
    if (created) saveSettings();
    const info = memberRankInfo(g, who);
    return ctx.reply(formatRank(info, `@${numberOf(who)}`), { mentions: [who] });
  }),
  cmd('ranks', ['ranklist', 'tiers'], 'Group rank tiers by days in the group', async (ctx) => {
    const lines = RANK_TIERS.map((t, i) => {
      const next = RANK_TIERS[i + 1];
      const range = next ? `${t.minDays}–${next.minDays - 1} days` : `${t.minDays}+ days`;
      return `${t.emoji} *${t.name}* — ${range}`;
    });
    return ctx.reply(`🏅 *Group Ranks* (by time in this group)\n${lines.join('\n')}\n\nCheck yours with .myrank`);
  }),
  cmd('topmembers', ['oldestmembers', 'longestmembers'], 'Longest-serving members in this group', async (ctx) => {
    const g = groupSettings(ctx.jid);
    const { created } = recordMember(g, ctx.sender);
    if (created) saveSettings();
    let participantIds;
    try { participantIds = (await meta(ctx)).participants.map((p) => p.id); } catch { /* tracked only */ }
    const top = topMembers(g, participantIds, { limit: 10 });
    if (!top.length) return ctx.reply('🏅 No member tenure tracked yet. Chat a little and try again.');
    const lines = top.map((info, i) =>
      `${i + 1}. ${info.emoji} @${numberOf(info.jid)} — *${info.name}*, ${info.days} day${info.days === 1 ? '' : 's'}${info.estimated ? ' (estimated)' : ''}`);
    return ctx.reply(`🏆 *Longest-Serving Members*\n${lines.join('\n')}`, { mentions: top.map((t) => t.jid) });
  }),
  cmd('setjoindate', ['setjoin'], 'Set a member join date for rank (admin): .setjoindate @user YYYY-MM-DD', async (ctx) => {
    if (!(await requireSenderAdmin(ctx))) return;
    const [target] = targetOf(ctx);
    const dateArg = (ctx.args || []).find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
    if (!target || !dateArg) return ctx.reply('Usage: .setjoindate @user YYYY-MM-DD');
    const joinedAt = Date.parse(`${dateArg}T00:00:00Z`);
    if (!Number.isFinite(joinedAt) || new Date(joinedAt).toISOString().slice(0, 10) !== dateArg) {
      return ctx.reply('⚠️ That date is not valid. Use YYYY-MM-DD, e.g. 2025-01-15');
    }
    if (joinedAt > Date.now()) return ctx.reply('⚠️ Join date cannot be in the future.');
    const g = groupSettings(ctx.jid);
    setJoinDate(g, target, joinedAt);
    saveSettings();
    const info = memberRankInfo(g, target);
    return ctx.reply(`✅ Join date set for @${numberOf(target)}: ${dateArg}\n${formatRank(info, `@${numberOf(target)}`)}`, { mentions: [target] });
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

  cmd('antibug', ['antibugs'], 'Anti-bug protection: group .antibug on/off · personal DM .antibug dm on/off/block', async (ctx) => {
    const args = ctx.args.map((a) => String(a).toLowerCase());
    if (args[0] === 'dm' || !ctx.isGroup) {
      if (!ctx.isOwner) return ctx.reply('🛡️ Only the bot owner can change personal anti-bug.');
      const settings = loadSettings();
      const mode = args[0] === 'dm' ? args[1] : args[0];
      if (mode === 'on') settings.antibugDm = 'on';
      else if (mode === 'block') settings.antibugDm = 'block';
      else if (mode === 'off') settings.antibugDm = 'off';
      else return ctx.reply(`🛡️ Personal anti-bug is *${(settings.antibugDm || 'off').toUpperCase()}*.\n.antibug dm on — ignore bug payloads in your DM and warn sender\n.antibug dm block — same, plus auto-block sender\n.antibug dm off — turn off`);
      saveSettings();
      return ctx.reply(`🛡️ Personal anti-bug is now *${settings.antibugDm.toUpperCase()}*.${settings.antibugDm === 'block' ? ' Bug senders in your DM will be blocked.' : settings.antibugDm === 'on' ? ' Bug payloads in your DM will be ignored and sender warned.' : ''}`);
    }
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = args[0] || '';
    if (v === 'on') g.antibug = true; else if (v === 'off') g.antibug = false;
    else return ctx.reply(`🛡️ Antibug is *${g.antibug ? 'ON' : 'OFF'}* in this group. Use .antibug on/off\nPersonal DM protection: .antibug dm on`);
    saveSettings();
    return ctx.reply(`🛡️ Antibug is now *${g.antibug ? 'ON' : 'OFF'}* in this group.${g.antibug ? ' Crash/lag payloads from non-admins will be deleted.' : ''}`);
  }, { groupOnly: false }),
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
🏅 Admin badge: ${g.adminbadge ? 'ON' : 'OFF'} · 🏷️ Rank tag: ${g.memberTag?.rankTag ? 'ON' : 'OFF'}${g.memberTag?.label ? ` (${g.memberTag.label})` : ''}
🔗 Antilink: ${g.antilink ? 'ON' : 'OFF'} · 🛡️ Antispam: ${g.antispam ? 'ON' : 'OFF'} · 🐛 Antibug: ${g.antibug ? 'ON' : 'OFF'} · 🤬 Antibadword: ${g.antibadword ? 'ON' : 'OFF'} · 👨‍👩‍👧 Anti-parent-abuse: ${g.antiparentabuse ? 'ON' : 'OFF'} · 🕊️ Anti-fight: ${g.antifight ? 'ON' : 'OFF'}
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
