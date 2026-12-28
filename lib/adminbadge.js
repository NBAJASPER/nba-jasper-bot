// Admin badges for group outputs.
//
// When .adminbadge is ON for a group (the default), bot messages that
// tag group admins show a badge after the mention: 👑 for the group
// creator/owner and 🛡️ for other admins. Regular members get no badge,
// and with .adminbadge off every mention is plain again.

const cleanJid = (jid = '') => String(jid).replace(/:\d+@/, '@');

function participantsOf(meta) {
  if (Array.isArray(meta)) return meta;
  return meta?.participants || [];
}

/** '👑' for the group creator, '🛡️' for an admin, '' otherwise/off. */
export function badgeFor(jid, meta, enabled = true) {
  if (!enabled || !jid) return '';
  const who = cleanJid(jid);
  const participant = participantsOf(meta).find((p) => cleanJid(p.id) === who);
  const owner = Array.isArray(meta) ? null : meta?.owner;
  if (participant?.admin === 'superadmin' || (owner && cleanJid(owner) === who)) return '👑';
  if (participant?.admin) return '🛡️';
  return '';
}

/** '@234… 👑' / '@234… 🛡️' when badged, plain '@234…' otherwise. */
export function taggedMention(jid, meta, enabled, numberOf) {
  const badge = badgeFor(jid, meta, enabled);
  return `@${numberOf(jid)}${badge ? ` ${badge}` : ''}`;
}
