// Group member rank by tenure: how long a member has been in the group.
//
// Tenure is tracked per group in group settings (`members`):
//   members[jid] = { joinedAt, estimated, source }
// - join event  -> joinedAt = join time, estimated = false, source = 'join'
// - first message from an unknown member -> joinedAt = then,
//   estimated = true, source = 'first-message' (real join date unknown,
//   an admin can correct it with .setjoindate)
// - .setjoindate -> estimated = false, source = 'admin'
// A member who leaves and rejoins keeps their original record, so the
// welcome message can say "welcome back" with their rank.

export const RANK_TIERS = [
  { name: 'Newcomer', emoji: '🌱', minDays: 0 },
  { name: 'Member', emoji: '⭐', minDays: 7 },
  { name: 'Regular', emoji: '🔥', minDays: 30 },
  { name: 'Veteran', emoji: '🎖️', minDays: 90 },
  { name: 'Elite', emoji: '💎', minDays: 180 },
  { name: 'Legend', emoji: '🏆', minDays: 365 },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const cleanJid = (jid = '') => String(jid).replace(/:\d+@/, '@');

/** Whole days between two timestamps (never negative). */
export function daysBetween(fromMs, toMs = Date.now()) {
  return Math.max(0, Math.floor((toMs - fromMs) / DAY_MS));
}

/** Tier for a tenure in days, plus the next tier (null at the top). */
export function rankForDays(days) {
  let tier = RANK_TIERS[0];
  let next = null;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (days >= RANK_TIERS[i].minDays) {
      tier = RANK_TIERS[i];
      next = RANK_TIERS[i + 1] || null;
    }
  }
  return { ...tier, next, daysToNext: next ? next.minDays - days : 0 };
}

function membersOf(group) {
  group.members ||= {};
  return group.members;
}

/**
 * Record a member if unknown. Returns { record, created }.
 * Existing records are kept as-is (tenure survives leave/rejoin).
 */
export function recordMember(group, jid, { at = Date.now(), estimated = true, source = 'first-message' } = {}) {
  const members = membersOf(group);
  const id = cleanJid(jid);
  if (!id.endsWith('@s.whatsapp.net')) return { record: null, created: false };
  if (members[id]) return { record: members[id], created: false };
  members[id] = { joinedAt: at, estimated: Boolean(estimated), source };
  return { record: members[id], created: true };
}

/** Force-set a member's join date (admin correction). */
export function setJoinDate(group, jid, joinedAt) {
  const members = membersOf(group);
  const id = cleanJid(jid);
  members[id] = { joinedAt, estimated: false, source: 'admin' };
  return members[id];
}

/**
 * Rank info for a member, or null if untracked.
 * { jid, joinedAt, estimated, source, days, name, emoji, next, daysToNext }
 */
export function memberRankInfo(group, jid, now = Date.now()) {
  const record = membersOf(group)[cleanJid(jid)];
  if (!record?.joinedAt) return null;
  const days = daysBetween(record.joinedAt, now);
  return {
    jid: cleanJid(jid),
    joinedAt: record.joinedAt,
    estimated: Boolean(record.estimated),
    source: record.source || (record.estimated ? 'first-message' : 'join'),
    days,
    ...rankForDays(days),
  };
}

/** Rank emoji for a member ('' when untracked) — for .online / welcome. */
export function rankEmojiFor(group, jid, now = Date.now()) {
  return memberRankInfo(group, jid, now)?.emoji || '';
}

const fmtDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Clean rank card text for .myrank / .rank @user. */
export function formatRank(info, tag) {
  const lines = [
    `${info.emoji} *${info.name}* — ${tag}`,
    `📅 In this group: *${info.days} day${info.days === 1 ? '' : 's'}*`,
    `🗓️ ${info.estimated ? 'First seen (estimated)' : 'Joined'}: ${fmtDate(info.joinedAt)}`,
  ];
  lines.push(info.next
    ? `⬆️ Next rank: ${info.next.emoji} *${info.next.name}* in ${info.daysToNext} day${info.daysToNext === 1 ? '' : 's'}`
    : '🏆 Highest rank reached. Respect!');
  return lines.join('\n');
}

/**
 * Longest-serving tracked members, oldest first.
 * participantIds (optional): only current group members are listed.
 */
export function topMembers(group, participantIds, { limit = 10, now = Date.now() } = {}) {
  const allowed = participantIds?.length ? new Set(participantIds.map(cleanJid)) : null;
  return Object.keys(membersOf(group))
    .filter((jid) => !allowed || allowed.has(jid))
    .map((jid) => memberRankInfo(group, jid, now))
    .filter(Boolean)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .slice(0, limit);
}
