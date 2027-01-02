// Sudo users: trusted helpers for one bot instance.
// Default-deny: a sudo user can run normal commands in private mode and
// only owner commands explicitly marked sudoAllowed. Sudo never grants
// premium and never becomes the owner. Identity comes only from the
// authenticated message key (sender / senderAlt), never from message text.

export const SUDO_CAP = 10;

export function normalizeJid(jid) {
  if (!jid || typeof jid !== 'string') return null;
  const clean = jid.trim().replace(/:\d+@/, '@');
  if (clean.endsWith('@s.whatsapp.net') || clean.endsWith('@lid')) return clean;
  return null;
}

export function pnJid(number) {
  const digits = String(number || '').replace(/\D/g, '');
  return digits ? `${digits}@s.whatsapp.net` : null;
}

/**
 * Parse a phone number typed by the owner.
 * Accepts +234..., 234..., 00234... and Nigerian local 0703.../0803...
 * (shown back normalized so the owner can verify). Returns digits or null.
 */
export function parsePhoneInput(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^0[789]\d{9}$/.test(digits)) digits = `234${digits.slice(1)}`; // Nigerian local
  if (!/^\d{10,15}$/.test(digits)) return null;
  if (digits.startsWith('0')) return null;
  return digits;
}

export function sudoList(settings) {
  if (!Array.isArray(settings.sudoUsers)) settings.sudoUsers = [];
  // Tolerate old/plain-string entries by upgrading them in place.
  // Mutate the same array: callers may already hold a reference to it.
  for (let i = settings.sudoUsers.length - 1; i >= 0; i--) {
    let u = settings.sudoUsers[i];
    if (typeof u === 'string') {
      const jid = normalizeJid(u);
      u = { pn: jid?.endsWith('@s.whatsapp.net') ? jid : null, lid: jid?.endsWith('@lid') ? jid : null };
      settings.sudoUsers[i] = u;
    }
    if (!u || (!u.pn && !u.lid)) settings.sudoUsers.splice(i, 1);
  }
  return settings.sudoUsers;
}

/**
 * Find the sudo entry for an authenticated sender identity.
 * pn/lid are JIDs from msg.key fields. If an entry knows both and the
 * incoming pair disagrees (same number, different LID), fail closed:
 * the number may have been reassigned.
 */
export function findSudo(settings, { pn = null, lid = null } = {}) {
  pn = normalizeJid(pn); lid = normalizeJid(lid);
  if (!pn && !lid) return null;
  for (const entry of sudoList(settings)) {
    const pnMatch = pn && entry.pn === pn;
    const lidMatch = lid && entry.lid === lid;
    if (!pnMatch && !lidMatch) continue;
    if (pn && entry.pn && entry.pn !== pn) return null; // identity conflict
    if (lid && entry.lid && entry.lid !== lid) return null; // identity conflict
    return entry;
  }
  return null;
}

export function isSudoUser(settings, identity) {
  return Boolean(findSudo(settings, identity));
}

/** Add a sudo user. Returns { ok, entry?, reason? }. */
export function addSudo(settings, { pn = null, lid = null, ownerNumber = null } = {}) {
  pn = normalizeJid(pn); lid = normalizeJid(lid);
  if (!pn && !lid) return { ok: false, reason: 'no-identity' };
  if (ownerNumber && pn === pnJid(ownerNumber)) return { ok: false, reason: 'owner' };
  const list = sudoList(settings);
  const existing = findSudo(settings, { pn, lid });
  if (existing) {
    // Fill in whichever identity we just learned.
    if (pn && !existing.pn) existing.pn = pn;
    if (lid && !existing.lid) existing.lid = lid;
    return { ok: false, reason: 'duplicate', entry: existing };
  }
  if (list.length >= SUDO_CAP) return { ok: false, reason: 'cap' };
  const entry = { pn, lid, addedAt: Date.now() };
  list.push(entry);
  // A sudo user is trusted help; clear any instance ban on them.
  if (Array.isArray(settings.banned)) {
    settings.banned = settings.banned.filter((j) => j !== pn && j !== lid);
  }
  return { ok: true, entry };
}

/** Remove a sudo user by pn and/or lid. Returns the removed entry or null. */
export function removeSudo(settings, { pn = null, lid = null } = {}) {
  const entry = findSudo(settings, { pn, lid });
  if (!entry) return null;
  settings.sudoUsers = sudoList(settings).filter((u) => u !== entry);
  return entry;
}

export function auditSudo(settings, { actor, command, target = null, result = 'run' } = {}) {
  if (!Array.isArray(settings.sudoAuditLog)) settings.sudoAuditLog = [];
  settings.sudoAuditLog.push({ at: Date.now(), actor, command, target, result });
  if (settings.sudoAuditLog.length > 100) settings.sudoAuditLog.splice(0, settings.sudoAuditLog.length - 100);
}
