// WhatsApp native member tags (the label + Admin badge shown next to a
// member's name in a group, like "God's Zeal  Admin  🛡️ Admin").
//
// IMPORTANT — member tags are SELF-ONLY on WhatsApp: an account can set
// the tag/badge for ITSELF in a group, never for another member. So the
// bot can only set the tag for its own paired account (the bot owner's
// number). Every other member must set their own tag themselves (or pair
// their own bot and use .ranktag / .settag there).
//
// Baileys exposes this as sock.updateMemberLabel(groupJid, label,
// { showAdminBadge }) in newer versions. It is guarded everywhere: if
// the installed Baileys build does not have the method, callers get
// { ok: false, reason: 'unsupported' } and reply with a clean fallback
// message instead of crashing.

import { recordMember, memberRankInfo } from './memberrank.js';

export const MEMBER_TAG_MAX = 30; // WhatsApp member-label length limit
export const NATIVE_TAG_UNSUPPORTED =
  '⚠️ Native WhatsApp member tags are not available in this Baileys version, so the tag next to your name was not changed.';

const cleanJid = (jid = '') => String(jid).replace(/:\d+@/, '@');

/** Truncate a label to WhatsApp's 30-character member-tag limit. */
export function truncateLabel(label = '') {
  return [...String(label).trim()].slice(0, MEMBER_TAG_MAX).join('').trim();
}

/** Rank label shown next to the name, e.g. "🏆 Legend" / "⭐ Member". */
export function rankLabel(info) {
  if (!info) return '';
  return truncateLabel(`${info.emoji} ${info.name}`);
}

/** The bot's own paired-account JID (the only account it can tag). */
export function ownJid(sock) {
  const id = sock?.user?.id || '';
  return id ? cleanJid(id) : '';
}

/** True when the bot's own account is an admin in this group metadata. */
export function botIsAdmin(meta, sock) {
  const own = ownJid(sock);
  if (!own) return false;
  return (meta?.participants || []).some((p) => cleanJid(p.id) === own && p.admin);
}

/** Per-group native-tag state, created/normalised on demand. */
export function memberTagState(group) {
  group.memberTag ||= {};
  const t = group.memberTag;
  t.label ??= ''; // last label we applied ('' = none)
  t.customLabel ??= ''; // .settag text ('' = none)
  t.rankTag ??= false; // .ranktag on/off
  t.rankTier ??= ''; // rank tier name last applied via ranktag
  t.showAdminBadge ??= false; // last native badge state we applied
  return t;
}

/**
 * The label that should currently sit next to the bot account's name:
 * rank label when .ranktag is on, else the custom .settag label, else
 * whatever label was there before (preserved), else empty.
 */
export function desiredLabel(group, info = null) {
  const t = memberTagState(group);
  if (t.rankTag && info) return rankLabel(info);
  if (t.customLabel) return truncateLabel(t.customLabel);
  return truncateLabel(t.label || '');
}

/**
 * Apply the native member tag for the bot's OWN account in a group.
 * label: explicit label, or null to use desiredLabel().
 * showAdminBadge: true/false, or null to preserve the last applied state
 *   (callers pass Boolean(group.adminbadge && botIsAdmin) for adminbadge).
 * Returns { ok, reason?, label, showAdminBadge } and never throws for a
 * missing Baileys method.
 */
export async function applyMemberTag(sock, groupJid, group, { label = null, showAdminBadge = null, info = null } = {}) {
  const t = memberTagState(group);
  const finalLabel = truncateLabel(label ?? desiredLabel(group, info));
  const finalBadge = showAdminBadge === null ? Boolean(t.showAdminBadge) : Boolean(showAdminBadge);
  if (typeof sock?.updateMemberLabel !== 'function') {
    return { ok: false, reason: 'unsupported', label: finalLabel, showAdminBadge: finalBadge };
  }
  try {
    await sock.updateMemberLabel(groupJid, finalLabel, { showAdminBadge: finalBadge });
  } catch (e) {
    return { ok: false, reason: 'error', error: e, label: finalLabel, showAdminBadge: finalBadge };
  }
  t.label = finalLabel;
  t.showAdminBadge = finalBadge;
  if (t.rankTag && info) t.rankTier = info.name;
  return { ok: true, label: finalLabel, showAdminBadge: finalBadge };
}

// Auto rank-tag checks are throttled per group so ordinary group traffic
// never spams the WhatsApp API; a tier change is picked up within the
// throttle window on the next message/join.
const AUTO_CHECK_THROTTLE_MS = 5 * 60 * 1000;
const lastAutoCheckAt = new Map(); // groupJid -> timestamp

/**
 * If .ranktag is on for this group and the bot account's tenure rank
 * tier has changed since the label was last applied, update the native
 * label (preserving the admin badge when .adminbadge is on and the bot
 * is an admin). Returns the apply result, or null when nothing was due.
 * save: optional settings save callback, called when state changes.
 */
export async function maybeAutoRankTag(sock, groupJid, group, { meta = null, getMeta = null, save = null, force = false, now = Date.now() } = {}) {
  const t = memberTagState(group);
  if (!t.rankTag) return null;
  const own = ownJid(sock);
  if (!own) return null;
  if (!force && now - (lastAutoCheckAt.get(groupJid) || 0) < AUTO_CHECK_THROTTLE_MS) return null;
  lastAutoCheckAt.set(groupJid, now);

  const { created } = recordMember(group, own, { at: now });
  const info = memberRankInfo(group, own, now);
  if (!info) { if (created) save?.(); return null; }
  const label = rankLabel(info);
  if (!force && t.rankTier === info.name && t.label === label) {
    if (created) save?.();
    return null; // tier unchanged — label already correct
  }
  // Metadata is only fetched when a label update is actually due.
  let resolvedMeta = meta;
  if (!resolvedMeta && getMeta && group.adminbadge) {
    try { resolvedMeta = await getMeta(); } catch { resolvedMeta = null; }
  }
  const showAdminBadge = Boolean(group.adminbadge && botIsAdmin(resolvedMeta, sock));
  const result = await applyMemberTag(sock, groupJid, group, { label, showAdminBadge, info });
  if (result.ok || created) save?.();
  return result;
}

/** Test helper: clear the auto-check throttle. */
export function resetAutoRankTagThrottle() {
  lastAutoCheckAt.clear();
}
