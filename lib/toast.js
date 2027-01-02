// Conversational .toast: a short, consent-first introduction run by the
// bot. The bot sends ONE line, then waits for the target's directed reply
// before sending the next. It never spams lines back to back, stops the
// moment the target says no, and hands over to the starter after 5 steps.
//
// State lives in settings.toastState (JSON-persisted with the rest of the
// per-instance settings), so sessions/opt-outs survive restarts. Sessions
// expire silently after SESSION_TIMEOUT_MS with no nudge message.

export const TOAST_LIMITS = {
  sessionTimeoutMs: 2 * 60 * 60 * 1000, // 2h of silence -> session just dies
  maxActivePerStarter: 3,
  maxStartsPerDay: 5,
  starterCooldownMs: 10 * 60 * 1000, // between two .toast starts
  targetCooldownMs: 24 * 60 * 60 * 1000, // after a closed session
  maxSteps: 5,
  maxClarifications: 2, // who/isbot answers before giving up politely
};

const cleanName = (name) => String(name || '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 30);

export function ensureToastState(settings) {
  settings.toastState ||= {};
  const s = settings.toastState;
  s.sessions ||= {}; // `${chatJid}|${target}` -> session
  s.optout ||= {}; // target -> at
  s.targetCooldown ||= {}; // target -> until
  s.starterStarts ||= {}; // starter -> { date, count, lastStart }
  return s;
}

const sessionKey = (chatJid, target) => `${chatJid}|${target}`;

function pruneExpired(state, now) {
  for (const [key, session] of Object.entries(state.sessions)) {
    if (now - session.lastAt > TOAST_LIMITS.sessionTimeoutMs) delete state.sessions[key];
  }
  for (const [target, until] of Object.entries(state.targetCooldown)) {
    if (until <= now) delete state.targetCooldown[target];
  }
}

const lagosDate = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(now));

// ---------------------------------------------------------------- lines
// Respectful, light Nigerian Pidgin. Variants are picked by session seed
// so two people do not get the exact same script every time.
const pickVariant = (variants, seed, step) => variants[Math.abs(seed + step * 7) % variants.length];

function openerLine(session, targetTag) {
  return pickVariant([
    `Hello ${targetTag} 👋 Na NBA JASPER BOT be this. ${session.starterName} ask me make I introduce una small, no pressure at all. E okay make we talk small? Reply *yes* if e dey okay, or *.notoast* if you no wan.`,
    `Good day ${targetTag} 🌹 I be NBA JASPER BOT. ${session.starterName} send me come greet you properly instead of just dropping message. Fit we talk small? Reply *yes*, or *.notoast* and I go waka jeje.`,
    `Hello ${targetTag} ✨ Na NBA JASPER BOT. ${session.starterName} talk say make I help am start conversation with respect. You gree make we chat small? *yes* to continue, *.notoast* to stop am.`,
  ], session.seed, 0);
}

const STEP_LINES = [
  // step 1: after consent
  [
    'Thank you for greeing 😊 Abeg, wetin be your name, and how your day dey go?',
    'I appreciate you 🙏 Wetin I fit call you, and how today dey treat you?',
    'Nice one 😊 Tell me your name small, and how your day be so far?',
  ],
  // step 2
  [
    'That one sweet me hear. Wetin dey make you smile pass, music, food, film, abi na sleep? 😄',
    'I like your vibe already. When you wan relax, wetin you dey do pass?',
    'Correct. Wetin be that small thing wey fit brighten your whole day?',
  ],
  // step 3
  [
    'You sound like person wey get sense and soft heart. Wetin you dey hustle or dream for this year?',
    'Na person like you dey make conversation easy. Wetin be one goal wey you dey chase now?',
    'I dey enjoy this talk o. If weekend free well-well, how you go spend am?',
  ],
  // step 4
  [
    (s) => `You don make this small talk sweet. ${s.starterName} na better person, e go like continue this gist with you directly. E okay if e say hello himself?`,
    (s) => `I no go lie, una fit click well. Make ${s.starterName} come continue from here himself, e dey okay by you?`,
    (s) => `This conversation don warm finish 😊 You go gree make ${s.starterName} take over and talk to you direct?`,
  ],
  // step 5: handover
  [
    (s) => `I don do my small part 🤝 ${s.starterName}, na your turn now. Talk like gentleman, no rush am. And thank you for your time, I appreciate you well-well 🌹`,
    (s) => `Na here my own work end 😊 ${s.starterName}, over to you. Keep am respectful and sweet. Thank you for chatting with me 🌹`,
    (s) => `Introduction complete ✅ ${s.starterName}, come greet her properly yourself. Madam, thank you for your patience and kindness 🌹`,
  ],
];

const DRY_LINES = [
  'No wahala 😊 Make I ask am easy: tea, coffee, abi na cold drink be your own?',
  'I understand, no pressure. Quick one: morning person abi night owl?',
  'E dey okay. Last small question from me: jollof abi fried rice? 😄',
];

const CLOSE_LINES = {
  stop: 'No wahala at all, I don stop. Sorry for disturbing you, and thank you for your time 🙏',
  boyfriend: 'I respect that one well-well 🙏 I don stop here. Wishing you and your person all the best.',
  minor: 'Thank you for telling me. I don stop here immediately. Take care of yourself 🙏',
  hostile: 'Sorry abeg, I no mean to disturb you. I don stop, no vex 🙏',
  dry: 'No wahala, I no go disturb you again. Thank you for your time, take care 🌹',
  clarify: 'No wahala, I go leave you in peace. If you change your mind, na the person go greet you himself. Take care 🌹',
};

function whoLine(session) {
  return `Na me be NBA JASPER BOT 🤖 ${session.starterName} ask me make I introduce una with respect, na why I message you. If e no dey okay, just reply *.notoast* and I go stop immediately.`;
}
function isBotLine(session) {
  return `Yes o, I be bot 🤖 NBA JASPER BOT. ${session.starterName} send me come start the conversation properly. E still dey okay make we talk small? Reply *yes* or *.notoast*.`;
}

// ---------------------------------------------------------- classifier
const norm = (text) => String(text || '')
  .toLowerCase()
  .replace(/[’']/g, "'")
  .replace(/[^\p{L}\p{N}\s']/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export function classifyToastReply(text, step = 0) {
  const t = norm(text);
  if (!t) return 'dry';

  // Minor first: safety beats everything.
  const ageMatch = t.match(/\b(?:i'?m|i am|am|age|aged|turning|just turned)\s+(\d{1,2})\b/);
  if ((ageMatch && Number(ageMatch[1]) < 18)
    || /\b(under ?18|underage|i'?m a minor|still in (jss|ss ?[12]|secondary school)|jss ?[123]|ss ?[12]\b)/.test(t)) {
    return 'minor';
  }

  // "No wahala / no problem / no vex" is agreement in Pidgin, not refusal.
  const agreeNo = /\bno (wahala|problem|vex|issue|stress)\b/.test(t);

  if (/\b(boyfriend|husband|fiance|fiancé|i'?m taken|i am taken|i get (guy|man|person)|married)\b/.test(t)) return 'boyfriend';

  if (!agreeNo && /^(no|nope|nah|never|stop|leave me|go away|not interested|i'?m not interested|don'?t (text|message|chat)|block|report|opt ?out|notoast)\b/.test(t)) return 'stop';
  if (!agreeNo && /\b(leave me alone|stop (texting|messaging|chatting)|not interested|don'?t disturb)\b/.test(t)) return 'stop';

  if (/\b(fuck off|fuck you|stupid|idiot|useless|mad man|you dey craze|craze|thunder fire|get lost|nonsense|rubbish|scam|scammer|fraud)\b/.test(t)) return 'hostile';

  if (/\b(who (is|be) (this|that)|who are you|na who|who dey talk|how did you get my number|where you get my number)\b/.test(t)) return 'who';
  if (/\b(are you (a )?(bot|ai|robot)|na bot|you be bot|chatgpt|is this (a )?bot)\b/.test(t)) return 'isbot';

  // Consent step: short yes/ok is a yes, not dryness.
  if (step === 0 && /^(yes|yeah|yep|sure|ok|okay|oya|go ahead|continue|e dey okay|its okay|it'?s okay|no wahala|no problem)\b/.test(t)) return 'engaged';

  const words = t.split(' ').filter(Boolean);
  if (/^(ok|okay|k|kk|lol|lmao|hmm|hm|fine|yes|yeah|sure|thanks|thank you|alright|cool|nice|wow|oh|ah|eh|na so|true)$/.test(t)
    || words.length <= 1) {
    return 'dry';
  }
  return 'engaged';
}

// ------------------------------------------------------------- session
export function startToast({ settings, chatJid, target, starter, starterName, targetTag, now = Date.now(), rng = Math.random }) {
  const state = ensureToastState(settings);
  pruneExpired(state, now);
  if (!target || target === starter) return { ok: false, error: 'Tag the person you want me to toast: .toast @person' };
  if (state.optout[target]) return { ok: false, error: 'That person don opt out of toast before. I no fit message them again.' };
  if ((state.targetCooldown[target] || 0) > now) return { ok: false, error: 'I don toast that person recently. Give am small time, no be every day.' };
  if (state.sessions[sessionKey(chatJid, target)]) return { ok: false, error: 'Toast don already dey run for that person here. Wait make dem reply.' };

  const active = Object.values(state.sessions).filter((s) => s.starter === starter);
  if (active.length >= TOAST_LIMITS.maxActivePerStarter) {
    return { ok: false, error: `You get ${active.length} toast wey still dey run. Finish those ones first.` };
  }
  const rec = state.starterStarts[starter] || { date: lagosDate(now), count: 0, lastStart: 0 };
  if (rec.date !== lagosDate(now)) { rec.date = lagosDate(now); rec.count = 0; }
  if (rec.count >= TOAST_LIMITS.maxStartsPerDay) return { ok: false, error: 'You don reach today toast limit. Try again tomorrow, gentleman no dey rush.' };
  if (now - rec.lastStart < TOAST_LIMITS.starterCooldownMs && rec.count > 0) {
    const mins = Math.ceil((TOAST_LIMITS.starterCooldownMs - (now - rec.lastStart)) / 60000);
    return { ok: false, error: `Small cooldown abeg. Try again in about ${mins} minute(s).` };
  }

  const session = {
    chatJid, target, starter,
    starterName: cleanName(starterName) || 'my guy',
    step: 0, dry: 0, clarifications: 0,
    seed: Math.floor(rng() * 1000),
    createdAt: now, lastAt: now,
  };
  state.sessions[sessionKey(chatJid, target)] = session;
  rec.count += 1;
  rec.lastStart = now;
  state.starterStarts[starter] = rec;
  return { ok: true, session, text: openerLine(session, targetTag || ''), mentions: [target] };
}

function closeSession(state, session, now, { optout = false, cooldown = true } = {}) {
  delete state.sessions[sessionKey(session.chatJid, session.target)];
  if (optout) state.optout[session.target] = now;
  else if (cooldown) state.targetCooldown[session.target] = now + TOAST_LIMITS.targetCooldownMs;
}

/**
 * Feed one directed reply from the target. Returns null when there is no
 * live session for this chat+sender (caller then treats it as a normal
 * message). Timeout is silent: an expired session returns null.
 */
export function handleToastReply({ settings, chatJid, sender, text, now = Date.now() }) {
  const state = ensureToastState(settings);
  const key = sessionKey(chatJid, sender);
  const session = state.sessions[key];
  if (!session) return null;
  if (now - session.lastAt > TOAST_LIMITS.sessionTimeoutMs) {
    delete state.sessions[key];
    return null; // silent, no nudge, message falls through as normal chat
  }

  const kind = classifyToastReply(text, session.step);
  session.lastAt = now;

  if (kind === 'minor' || kind === 'boyfriend' || kind === 'stop' || kind === 'hostile') {
    closeSession(state, session, now, { optout: true });
    return { text: CLOSE_LINES[kind], mentions: [], closed: true, classification: kind };
  }
  if (kind === 'who' || kind === 'isbot') {
    session.clarifications += 1;
    if (session.clarifications > TOAST_LIMITS.maxClarifications) {
      closeSession(state, session, now);
      return { text: CLOSE_LINES.clarify, mentions: [], closed: true, classification: kind };
    }
    return { text: kind === 'who' ? whoLine(session) : isBotLine(session), mentions: [], closed: false, classification: kind };
  }
  if (kind === 'dry') {
    session.dry += 1;
    if (session.dry >= 2) {
      closeSession(state, session, now);
      return { text: CLOSE_LINES.dry, mentions: [], closed: true, classification: kind };
    }
    return { text: pickVariant(DRY_LINES, session.seed, session.step), mentions: [], closed: false, classification: kind };
  }

  // engaged: advance exactly one step
  session.dry = 0;
  session.step += 1;
  const variants = STEP_LINES[session.step - 1];
  const line = pickVariant(variants, session.seed, session.step);
  const out = typeof line === 'function' ? line(session) : line;
  const done = session.step >= TOAST_LIMITS.maxSteps;
  if (done) closeSession(state, session, now);
  return { text: out, mentions: [], closed: done, classification: kind, step: session.step };
}

export function findToastSession(settings, chatJid, target) {
  const state = ensureToastState(settings);
  return state.sessions[sessionKey(chatJid, target)] || null;
}

/** Stop sessions in a chat where sender is starter, target, or owner. */
export function stopToast({ settings, chatJid, sender, isOwner = false, target = null, now = Date.now() }) {
  const state = ensureToastState(settings);
  pruneExpired(state, now);
  let stopped = 0;
  for (const session of Object.values(state.sessions)) {
    if (session.chatJid !== chatJid) continue;
    if (target && session.target !== target) continue;
    if (isOwner || session.starter === sender || session.target === sender) {
      closeSession(state, session, now);
      stopped += 1;
    }
  }
  return stopped;
}

export function optOutToast({ settings, sender, chatJid = null, now = Date.now() }) {
  const state = ensureToastState(settings);
  state.optout[sender] = now;
  let stopped = 0;
  for (const session of Object.values(state.sessions)) {
    if (session.target === sender && (!chatJid || session.chatJid === chatJid)) {
      delete state.sessions[sessionKey(session.chatJid, session.target)];
      stopped += 1;
    }
  }
  return stopped;
}

export function optInToast({ settings, sender }) {
  const state = ensureToastState(settings);
  const had = Boolean(state.optout[sender]);
  delete state.optout[sender];
  delete state.targetCooldown[sender];
  return had;
}
