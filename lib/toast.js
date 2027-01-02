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

// A person has two authenticated identities on WhatsApp now: phone JID and
// LID. A mention may carry one form while their reply arrives with the
// other, so sessions store every known alias and match on any of them.
// Aliases only ever come from authenticated key fields / lidMapping,
// never from message text or quote context.
export const normJid = (jid) => (jid ? String(jid).replace(/:\d+@/, '@') : null);
export const aliasSet = (...jids) => [...new Set(jids.flat().map(normJid).filter(Boolean))];
export const sessionAliases = (session) => aliasSet(session.target, session.targetAliases || []);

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
// Respectful English. Variants are picked by session seed
// so two people do not get the exact same script every time.
const pickVariant = (variants, seed, step) => variants[Math.abs(seed + step * 7) % variants.length];

function openerLine(session, targetTag) {
  return pickVariant([
    `Hello ${targetTag} 👋 This is NBA JASPER BOT. ${session.starterName} asked me to introduce you both, with no pressure at all. Is it okay if we talk a little? Reply *yes* if that is okay, or *.notoast* if you would rather not.`,
    `Good day ${targetTag} 🌹 I am NBA JASPER BOT. ${session.starterName} sent me to greet you properly instead of just dropping a message. May we talk a little? Reply *yes*, or *.notoast* and I will leave quietly.`,
    `Hello ${targetTag} ✨ This is NBA JASPER BOT. ${session.starterName} asked me to help start a conversation respectfully. Would you like to chat a little? *yes* to continue, *.notoast* to stop.`,
  ], session.seed, 0);
}

const STEP_LINES = [
  [
    'Thank you for agreeing 😊 Please, what is your name, and how is your day going?',
    'I appreciate you 🙏 What may I call you, and how is today treating you?',
    'Lovely 😊 Please tell me your name, and how has your day been so far?',
  ],
  [
    'That is lovely to hear. What makes you smile most: music, food, film, or sleep? 😄',
    'I like your energy already. When you want to relax, what do you enjoy most?',
    'Wonderful. What is one small thing that can brighten your whole day?',
  ],
  [
    'You sound thoughtful and kind-hearted. What are you working toward or dreaming of this year?',
    'People like you make conversation easy. What is one goal you are pursuing now?',
    'I am enjoying this conversation. If your weekend were completely free, how would you spend it?',
  ],
  [
    (s) => `You have made this little conversation lovely. ${s.starterName} is a good person and would like to continue chatting with you directly. Is it okay if he says hello himself?`,
    (s) => `Honestly, you two might get along well. May ${s.starterName} continue from here himself? Is that okay with you?`,
    (s) => `This conversation has warmed up nicely 😊 Would you allow ${s.starterName} to take over and talk to you directly?`,
  ],
  [
    (s) => `I have done my small part 🤝 ${s.starterName}, it is your turn now. Speak like a gentleman and do not rush her. Thank you for your time; I truly appreciate you 🌹`,
    (s) => `That is where my part ends 😊 ${s.starterName}, over to you. Keep it respectful and kind. Thank you for chatting with me 🌹`,
    (s) => `Introduction complete ✅ ${s.starterName}, please greet her properly yourself. Thank you for your patience and kindness 🌹`,
  ],
];

const DRY_LINES = [
  'No problem 😊 Let me make it easy: tea, coffee, or a cold drink?',
  'I understand, no pressure. Quick one: are you a morning person or a night owl?',
  'That is okay. One last small question from me: jollof rice or fried rice? 😄',
];

const CLOSE_LINES = {
  stop: 'No problem at all, I have stopped. Sorry for disturbing you, and thank you for your time 🙏',
  boyfriend: 'I completely respect that 🙏 I will stop here. Wishing you and your partner all the best.',
  minor: 'Thank you for telling me. I have stopped here immediately. Take care of yourself 🙏',
  hostile: 'I am sorry, I did not mean to disturb you. I have stopped now 🙏',
  dry: 'No problem, I will not disturb you again. Thank you for your time; take care 🌹',
  clarify: 'No problem, I will leave you in peace. If you change your mind, he can greet you himself. Take care 🌹',
};

function whoLine(session) {
  return `I am NBA JASPER BOT 🤖 ${session.starterName} asked me to introduce you both respectfully, which is why I messaged you. If that is not okay, reply *.notoast* and I will stop immediately.`;
}
function isBotLine(session) {
  return `Yes, I am a bot 🤖 NBA JASPER BOT. ${session.starterName} sent me to start the conversation properly. Is it still okay for us to talk a little? Reply *yes* or *.notoast*.`;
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
export function startToast({ settings, chatJid, target, targetAliases = [], starter, starterName, targetTag, force = false, now = Date.now(), rng = Math.random }) {
  const state = ensureToastState(settings);
  pruneExpired(state, now);
  target = normJid(target);
  const aliases = aliasSet(target, targetAliases);
  if (!target || aliases.includes(normJid(starter))) return { ok: false, error: 'Tag the person you want me to toast: .toast @person' };
  if (aliases.some((a) => state.optout[a])) return { ok: false, error: 'That person has opted out of toast before. I cannot message them again.' };
  const cooldownUntil = Math.max(0, ...aliases.map((a) => state.targetCooldown[a] || 0));
  if (cooldownUntil > now && !force) {
    const mins = Math.ceil((cooldownUntil - now) / 60000);
    const when = mins >= 60 ? `about ${Math.ceil(mins / 60)} hour(s)` : `about ${mins} minute(s)`;
    return { ok: false, error: `I toasted that person recently. Please give it ${when}.` };
  }
  if (force) {
    // Owner force bypasses cooldown only, never opt-out, once per hour.
    state.forceLog ||= {};
    const lastForce = Math.max(0, ...aliases.map((a) => state.forceLog[a] || 0));
    if (now - lastForce < 60 * 60 * 1000) return { ok: false, error: 'Force restart was used for that person within the last hour. Please wait.' };
    for (const a of aliases) { state.forceLog[a] = now; delete state.targetCooldown[a]; }
  }
  if (Object.values(state.sessions).some((x) => x.chatJid === chatJid && sessionAliases(x).some((a) => aliases.includes(a)))) return { ok: false, error: 'A toast is already running for that person here. Please wait for a reply.' };

  const active = Object.values(state.sessions).filter((s) => s.starter === starter);
  if (active.length >= TOAST_LIMITS.maxActivePerStarter) {
    return { ok: false, error: `You have ${active.length} toast conversations still running. Finish those first.` };
  }
  const rec = state.starterStarts[starter] || { date: lagosDate(now), count: 0, lastStart: 0 };
  if (rec.date !== lagosDate(now)) { rec.date = lagosDate(now); rec.count = 0; }
  if (rec.count >= TOAST_LIMITS.maxStartsPerDay) return { ok: false, error: 'You have reached the daily toast limit. Try again tomorrow; a gentleman does not rush.' };
  if (now - rec.lastStart < TOAST_LIMITS.starterCooldownMs && rec.count > 0) {
    const mins = Math.ceil((TOAST_LIMITS.starterCooldownMs - (now - rec.lastStart)) / 60000);
    return { ok: false, error: `Please wait a little. Try again in about ${mins} minute(s).` };
  }

  const session = {
    chatJid, target, targetAliases: aliases, starter,
    starterName: cleanName(starterName) || 'a friend',
    step: 0, dry: 0, clarifications: 0,
    seenIds: [], lastBotAt: now, reaskedStep: -1, clarifiedStep: -1,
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
  for (const alias of sessionAliases(session)) {
    if (optout) state.optout[alias] = now;
    else if (cooldown) state.targetCooldown[alias] = now + TOAST_LIMITS.targetCooldownMs;
  }
}

/**
 * Feed one directed reply from the target. Returns null when there is no
 * live session for this chat+sender (caller then treats it as a normal
 * message). Timeout is silent: an expired session returns null.
 */
export function handleToastReply({ settings, chatJid, sender, senderAliases = [], text, messageId = null, sentAt = null, quotedId = null, now = Date.now() }) {
  const state = ensureToastState(settings);
  const session = findToastSession(settings, chatJid, aliasSet(sender, senderAliases));
  if (!session) return null;
  const key = sessionKey(session.chatJid, session.target);
  if (now - session.lastAt > TOAST_LIMITS.sessionTimeoutMs) {
    delete state.sessions[key];
    return null; // silent, no nudge, message falls through as normal chat
  }
  // Learn the target's other authenticated identity for next time.
  session.targetAliases = aliasSet(sessionAliases(session), sender, senderAliases);

  // Duplicate/backlog guard (persisted, survives restarts): the same
  // message delivered twice, a stale reply sent before our last line, or
  // a late answer quoting the opener after we already moved on must never
  // advance the toast or count as dry.
  session.seenIds ||= [];
  if (messageId && session.seenIds.includes(messageId)) return null;
  if (messageId) { session.seenIds.push(messageId); session.seenIds = session.seenIds.slice(-50); }
  if (sentAt && session.step >= 1 && sentAt < (session.lastBotAt || 0) - 5000) return null;
  if (quotedId && session.openerId && quotedId === session.openerId && session.step >= 1) return null;

  const kind = classifyToastReply(text, session.step);
  session.lastAt = now;

  const currentLine = () => {
    const variants = STEP_LINES[Math.max(0, session.step - 1)];
    const line = pickVariant(variants, session.seed, session.step);
    return typeof line === 'function' ? line(session) : line;
  };
  // Confusion ("??") is not dryness: clarify once per step, then wait.
  if (/^\?+$/.test(String(text || '').trim()) || /^(huh|what|eh|pardon)\??$/i.test(String(text || '').trim())) {
    if (session.clarifiedStep === session.step) return null;
    session.clarifiedStep = session.step;
    session.lastBotAt = now;
    return { text: `Sorry, let me say it simply 😊 ${session.step === 0 ? 'Is it okay if we talk a little? Reply yes, or .notoast to stop.' : currentLine()}`, mentions: [], closed: false, classification: 'confused' };
  }
  // A repeated yes/ok after consent is an acknowledgement, not a dry
  // answer: re-ask the current question once, then wait quietly.
  if (session.step >= 1 && /^(yes|yeah|yep|sure|ok|okay|oya|go ahead|continue)$/.test(norm(text))) {
    if (session.reaskedStep === session.step) return null;
    session.reaskedStep = session.step;
    session.lastBotAt = now;
    return { text: currentLine(), mentions: [], closed: false, classification: 'ack' };
  }

  if (kind === 'minor' || kind === 'boyfriend' || kind === 'stop' || kind === 'hostile') {
    closeSession(state, session, now, { optout: true });
    session.lastBotAt = now; return { text: CLOSE_LINES[kind], mentions: [], closed: true, classification: kind };
  }
  if (kind === 'who' || kind === 'isbot') {
    session.clarifications += 1;
    if (session.clarifications > TOAST_LIMITS.maxClarifications) {
      closeSession(state, session, now);
      return { text: CLOSE_LINES.clarify, mentions: [], closed: true, classification: kind };
    }
    session.lastBotAt = now; return { text: kind === 'who' ? whoLine(session) : isBotLine(session), mentions: [], closed: false, classification: kind };
  }
  // Laughter/emoji/banter is engagement, not dryness: play along and
  // re-ask, capped so lively never becomes pestering.
  const rawText = String(text || '').trim();
  if (['🙄', '😒', '🖕'].some((e) => rawText.includes(e))) {
    closeSession(state, session, now, { optout: true });
    session.lastBotAt = now;
    return { text: CLOSE_LINES.stop, mentions: [], closed: true, classification: 'stop' };
  }
  if (/^[\p{Extended_Pictographic}\s]+$/u.test(rawText) || /^(omoh|omo|crazy|mad|omo+|chai|ehn|lol+|lmao+|haha+|😂+|🤣+|😭+)$/i.test(norm(rawText))) {
    session.playfulReasks = (session.playfulReasks || 0) + 1;
    if (session.playfulReasks > 4) return null;
    session.dry = 0;
    session.lastBotAt = now;
    const lines = [
      'You are laughing at me already 😂 Okay, answer me properly now:',
      'I see you 😄 No escaping this question:',
      'Crazy indeed 😂 Let us continue:',
    ];
    return { text: `${pickVariant(lines, session.seed, session.playfulReasks)} ${session.step === 0 ? 'Is it okay if we talk a little? Reply yes, or .notoast to stop.' : currentLine()}`, mentions: [], closed: false, classification: 'playful' };
  }
  if (kind === 'dry') {
    session.dry += 1;
    if (session.dry >= 3) {
      closeSession(state, session, now);
      return { text: CLOSE_LINES.dry, mentions: [], closed: true, classification: kind };
    }
    session.lastBotAt = now; return { text: pickVariant(DRY_LINES, session.seed, session.step), mentions: [], closed: false, classification: kind };
  }

  // engaged: advance exactly one step
  session.dry = 0;
  session.step += 1;
  const variants = STEP_LINES[session.step - 1];
  const line = pickVariant(variants, session.seed, session.step);
  const out = typeof line === 'function' ? line(session) : line;
  const done = session.step >= TOAST_LIMITS.maxSteps;
  if (done) closeSession(state, session, now);
  session.lastBotAt = now; return { text: out, mentions: [], closed: done, classification: kind, step: session.step };
}

export function findToastSession(settings, chatJid, target) {
  const state = ensureToastState(settings);
  const aliases = aliasSet(target);
  return Object.values(state.sessions).find(
    (x) => x.chatJid === chatJid && sessionAliases(x).some((a) => aliases.includes(a)),
  ) || null;
}

/** Stop sessions in a chat where sender is starter, target, or owner. */
export function stopToast({ settings, chatJid, sender, senderAliases = [], isOwner = false, target = null, now = Date.now() }) {
  const state = ensureToastState(settings);
  pruneExpired(state, now);
  const senderIds = aliasSet(sender, senderAliases);
  let stopped = 0;
  for (const session of Object.values(state.sessions)) {
    if (session.chatJid !== chatJid) continue;
    if (target && !sessionAliases(session).includes(normJid(target))) continue;
    const byTarget = sessionAliases(session).some((a) => senderIds.includes(a));
    if (isOwner || session.starter === sender || byTarget) {
      // Owner/starter stopping (e.g. after a bug) must not lock the target
      // out for 24h; a short cooldown still prevents stop/start spam.
      // The target stopping it themselves keeps the full cooldown.
      if (byTarget && !isOwner && session.starter !== sender) closeSession(state, session, now);
      else {
        closeSession(state, session, now, { cooldown: false });
        for (const alias of sessionAliases(session)) state.targetCooldown[alias] = now + 3 * 60 * 1000;
      }
      stopped += 1;
    }
  }
  return stopped;
}

export function optOutToast({ settings, sender, senderAliases = [], chatJid = null, now = Date.now() }) {
  const state = ensureToastState(settings);
  const senderIds = aliasSet(sender, senderAliases);
  for (const alias of senderIds) state.optout[alias] = now;
  let stopped = 0;
  for (const session of Object.values(state.sessions)) {
    if (sessionAliases(session).some((a) => senderIds.includes(a)) && (!chatJid || session.chatJid === chatJid)) {
      delete state.sessions[sessionKey(session.chatJid, session.target)];
      stopped += 1;
    }
  }
  return stopped;
}

export function optInToast({ settings, sender, senderAliases = [] }) {
  const state = ensureToastState(settings);
  const senderIds = aliasSet(sender, senderAliases);
  const had = senderIds.some((a) => state.optout[a]);
  for (const alias of senderIds) {
    delete state.optout[alias];
    delete state.targetCooldown[alias];
  }
  return had;
}
