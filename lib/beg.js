// Person-to-person coin requests. No random stranger, no coins from nowhere:
// a request only moves coins when the named target chooses to give.
export const BEG_TTL_MS = 30 * 60000;
export const BEG_MIN = 10;
export const BEG_MAX = 5000;

export function begState(settings) {
  settings.begState ||= {};
  const s = settings.begState;
  s.requests ||= {}; // requesterJid -> { chat, requester, target, amount, reason, at, expires }
  s.history ||= []; // { requester, target, at }
  s.optout ||= {}; // jid -> true (does not receive beg requests)
  s.blocked ||= {}; // targetJid -> { requesterJid: true }
  return s;
}

export function pruneBeg(settings, now = Date.now()) {
  const s = begState(settings);
  for (const [k, r] of Object.entries(s.requests)) if (!r || r.expires <= now) delete s.requests[k];
  s.history = s.history.filter((h) => now - h.at < 86400000).slice(-500);
  return s;
}

export function createBeg(settings, { chat, requester, target, amount, reason = '' }, now = Date.now()) {
  const s = pruneBeg(settings, now);
  if (!target || target === requester) return { ok: false, error: 'usage' };
  if (!Number.isInteger(amount) || amount < BEG_MIN || amount > BEG_MAX) return { ok: false, error: 'amount' };
  if (s.optout[target]) return { ok: false, error: 'optout' };
  if (s.blocked[target]?.[requester]) return { ok: false, error: 'blocked' };
  if (s.requests[requester]) return { ok: false, error: 'pending' };
  const mine = s.history.filter((h) => h.requester === requester);
  if (mine.length >= 3) return { ok: false, error: 'daily' };
  if (mine.some((h) => h.target === target)) return { ok: false, error: 'same-target' };
  const request = { chat, requester, target, amount, reason: String(reason || '').slice(0, 80), at: now, expires: now + BEG_TTL_MS };
  s.requests[requester] = request;
  s.history.push({ requester, target, at: now });
  return { ok: true, request };
}

/** Oldest live request addressed to target in this chat, or null. */
export function begFor(settings, chat, target, now = Date.now()) {
  const s = pruneBeg(settings, now);
  return Object.values(s.requests)
    .filter((r) => r.chat === chat && r.target === target)
    .sort((a, b) => a.at - b.at)[0] || null;
}

/**
 * Target gives (full or partial). Validates everything before touching either
 * balance, then moves coins and closes the request in one step.
 */
export function settleBeg(settings, economyOf, chat, target, amount, now = Date.now()) {
  const s = pruneBeg(settings, now);
  const req = begFor(settings, chat, target, now);
  if (!req) return { ok: false, error: 'none' };
  const give = amount == null ? req.amount : amount;
  if (!Number.isInteger(give) || give <= 0 || give > req.amount) return { ok: false, error: 'amount', request: req };
  const from = economyOf(target);
  const to = economyOf(req.requester);
  if ((from.balance || 0) < give) return { ok: false, error: 'balance', request: req, balance: from.balance || 0 };
  from.balance -= give;
  to.balance = (to.balance || 0) + give;
  delete s.requests[req.requester];
  return { ok: true, request: req, amount: give, fromBalance: from.balance, toBalance: to.balance };
}

export function declineBeg(settings, chat, target, now = Date.now()) {
  const s = pruneBeg(settings, now);
  const req = begFor(settings, chat, target, now);
  if (!req) return null;
  delete s.requests[req.requester];
  return req;
}
