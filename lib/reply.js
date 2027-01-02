// Contextual .reply: read the quoted message, classify its intent, and
// answer that intent in English. Never the old generic canned line.

const RULES = [
  ['sad', /\b(sad|depressed|hurt|lost my|passed away|rip|heartbroken|condolence|not (ok|okay|fine)|i'?m tired|stressed)\b|😢|💔/],
  ['thanks', /\b(thanks?|thank (you|u)|tnx|tysm|appreciate|grateful|god bless)\b/],
  ['request', /\b(please|pls|plz|abeg|help me|(can|could) (you|u|someone|anyone)|send me|give me|i need|i want)\b/],
  ['laugh', /\b(lo+l|lmao+|lmfao|(ha){2,}|funny|crazy|omoh|omo)\b|😂|🤣|💀/],
  ['question', /\?|^(omo[ ,]+)?(what|why|how|who|where|when|wetin|is|are|do|does|did|can)\b|\b(what('s| is)? (going on|happening)|confused|i don'?t (get|understand)|going on here)\b/],
  ['greeting', /^(hi+|hey+|hello+|yo|good (morning|afternoon|evening)|how far|how (are )?you|wassup|sup)\b/],
  ['compliment', /\b(nice|great|awesome|beautiful|amazing|clean|sweet|well done|love (this|it)|i like|congrats|proud of)\b|🔥|😍/],
];

export function classifyQuoted(text) {
  const t = String(text || '').toLowerCase().replace(/[’]/g, "'").trim();
  if (!t) return 'unknown';
  // "Omo what going on here" is a question, not laughter.
  if (/\b(what|wetin)\b.*\b(going on|happening)\b/.test(t)) return 'question';
  for (const [intent, re] of RULES) if (re.test(t)) return intent;
  return t.split(/\s+/).length >= 2 ? 'statement' : 'unknown';
}

const LINES = {
  question: [
    '{n}, good question 😄 We are just testing the bot and having fun here. Join us!',
    'Somebody brief {n} properly 👀 The bot is awake and causing small trouble.',
    '{n}, you are not the only one confused 😂 Stay, it gets better.',
    'Fair question, {n}. Short answer: Jasper and his bot are at work 🤖',
    '{n}, let me break it down: fun is happening here. That is all 😄',
  ],
  greeting: [
    'Hey {n} 👋 Good to see you. How is your day going?',
    '{n}, welcome 😊 What is new with you today?',
    'Hello {n} ✨ You came at the right time.',
    '{n}, greetings! Hope today is treating you well.',
  ],
  thanks: [
    'Anytime, {n} 🙏 That is what I am here for.',
    'You are welcome, {n} 🤝 Glad it helped.',
    '{n}, appreciate you too. We move together 💪',
    'No wahala at all, {n} 😊 Anytime.',
  ],
  request: [
    '{n}, I hear the request 🙋 Who here can help with that?',
    'Noted, {n}. Send the details and let us sort it out.',
    '{n}, on it. Give us a moment to arrange it properly.',
    'Help wanted for {n} 📢 Let us not leave them hanging.',
  ],
  laugh: [
    '{n} is finished 😂😂 I see you!',
    'That laugh is contagious, {n} 🤣',
    '{n}, you cannot keep it together and I respect it 😂',
    'See {n} laughing like the joke paid rent 😄',
  ],
  sad: [
    'Sorry you are dealing with this, {n} 🙏 I hope things get easier soon.',
    'That sounds heavy, {n}. Take your time, we are here.',
    '{n}, I am sorry. Please talk to someone close if it gets too much.',
    'Stay strong, {n} 💐 Better days are coming.',
  ],
  compliment: [
    '{n}, that is kind of you 😊 Thank you!',
    'Good vibes from {n} today ✨ We appreciate you.',
    '{n} knows how to make people smile 😄',
    'Thank you, {n} 🙏 That means a lot to the team.',
  ],
  statement: [
    'Noted, {n} 👀 Tell us more.',
    'Interesting point, {n}. I am listening.',
    '{n}, fair enough. What made you say that?',
    'I see you, {n} 😄 Continue, we are following.',
  ],
  unknown: [
    '{n}, say more? I want to understand you properly 😊',
    'Hmm, {n} 👀 Break it down for me small.',
    '{n}, I am listening. Give me the full gist.',
  ],
  media: [
    '{n}, I see the media 👀 I cannot read that one, but I am following the vibe.',
    'That one speaks for itself, {n} 😄',
  ],
};

export function extractQuotedText(msg) {
  const ci = msg?.message?.extendedTextMessage?.contextInfo
    || msg?.message?.imageMessage?.contextInfo
    || msg?.message?.videoMessage?.contextInfo
    || {};
  let q = ci.quotedMessage;
  q = q?.ephemeralMessage?.message || q?.viewOnceMessage?.message || q?.viewOnceMessageV2?.message || q;
  if (!q) return { text: '', hasMedia: false };
  const text = q.conversation || q.extendedTextMessage?.text
    || q.imageMessage?.caption || q.videoMessage?.caption || q.documentMessage?.caption || '';
  const hasMedia = Boolean(q.imageMessage || q.videoMessage || q.audioMessage || q.stickerMessage || q.documentMessage);
  return { text: String(text || ''), hasMedia };
}

/** Pick a contextual line, avoiding recent repeats stored in settings. */
export function contextualReply({ settings, quotedText, hasMedia = false, tag, rng = Math.random }) {
  const intent = !quotedText && hasMedia ? 'media' : classifyQuoted(quotedText);
  const pool = LINES[intent] || LINES.unknown;
  settings.lastReplyLines ||= [];
  const fresh = pool.filter((line) => !settings.lastReplyLines.includes(line));
  const choices = fresh.length ? fresh : pool;
  const line = choices[Math.floor(rng() * choices.length)];
  settings.lastReplyLines = [...settings.lastReplyLines, line].slice(-8);
  return { intent, text: line.replace('{n}', tag) };
}
