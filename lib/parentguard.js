import { getGroupMetadata } from './groupmeta.js';
import { taggedMention } from './adminbadge.js';

// Parent-abuse guard: detects insults aimed at someone's parents
// (English + Nigerian Pidgin) while letting respectful mentions pass.
//
// A message only triggers when a parent reference ("your mama",
// "ur papa", "your mother", "your parents", "mama wey born you", ...)
// appears close to an insult/abuse word or phrase, or when a known
// parent-insult phrase is used. Plain mentions like "your mother is
// beautiful" or "greet your papa for me" never trigger.

const PARENT_RE =
  /\b(?:your|ur|ya|una)\s+(?:mama|mom|mommy|mother|papa|dad|daddy|father|parents?|mumsy|popsy)\b|\b(?:mama|papa|mother|father|mom|dad)\s+wey\s+born\s+(?:you|u)\b/g;

// Insult/abuse words and phrases. Checked by proximity to a parent
// reference so unrelated sentences do not trigger the guard.
const INSULTS = [
  // English
  'stupid', 'foolish', 'fool', 'idiot', 'useless', 'worthless', 'bastard',
  'bitch', 'whore', 'prostitute', 'slut', 'witch', 'mad', 'crazy',
  'insane', 'animal', 'dog', 'goat', 'pig', 'dirty', 'stink', 'stinks',
  'smell', 'smells', 'ugly', 'poor', 'broke', 'beggar', 'thief',
  'criminal', 'fuck', 'fucking', 'suck', 'dick', 'pussy', 'breast',
  'die', 'dead', 'kill', 'curse', 'cursed', 'shame', 'shameless',
  'nonsense', 'rubbish', 'trash', 'hopeless', 'senseless', 'brainless',
  'retard', 'moron', 'dumb', 'lazy', 'jobless', 'failure', 'disgrace',
  'no sense', 'no get sense', 'not get sense', 'head no correct',
  'head dey shake', 'thunder fire', 'ogun kill', 'sango kill',
  'god punish', 'na ashawo', 'is a witch', 'is mad', 'is crazy',
  // Nigerian Pidgin
  'ashawo', 'olosho', 'werey', 'mumu', 'ode', 'kolo', 'craze',
  'toto', 'nyash', 'yansh', 'oloshi', 'oloriburuku', 'oniranu',
  'alaye baje', 'no correct', 'dey mad', 'don mad', 'na fool',
  'na mumu', 'na werey', 'na ode', 'na animal', 'na goat',
];

// Whole phrases that are parent abuse on their own.
const DIRECT_PHRASES = [
  'fuck your mother', 'fuck your mom', 'fuck your mama',
  'fuck ur mother', 'fuck ur mom', 'fuck ur mama',
  'your mama toto', 'ur mama toto', 'your mother toto',
  'thunder fire your mama', 'thunder fire your papa',
  'thunder fire ur mama', 'thunder fire ur papa',
  'ogun kill your mama', 'ogun kill your papa',
  'son of a bitch', 'motherfucker', 'mother fucker',
  'your mama na ashawo', 'ur mama na ashawo',
  'your papa no get sense', 'ur papa no get sense',
  'your mama no get sense', 'ur mama no get sense',
];

function normalize(text) {
  return ` ${String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** True when the text abuses/insults someone's parents. */
export function isParentAbuse(text) {
  const t = normalize(text);
  if (!t.trim()) return false;
  if (DIRECT_PHRASES.some((p) => t.includes(` ${p} `) || t.includes(` ${p}`))) return true;

  const parents = [...t.matchAll(PARENT_RE)];
  if (!parents.length) return false;

  const words = t.trim().split(' ');
  // Token index of each parent reference (start and end).
  const parentSpans = parents.map((m) => {
    const before = t.slice(0, m.index).trim();
    const start = before ? before.split(' ').length : 0;
    const len = m[0].trim().split(' ').length;
    return [start, start + len - 1];
  });

  for (const insult of INSULTS) {
    const parts = insult.split(' ');
    for (let i = 0; i + parts.length <= words.length; i += 1) {
      if (words.slice(i, i + parts.length).join(' ') !== insult) continue;
      const insultStart = i;
      const insultEnd = i + parts.length - 1;
      // Insult must sit within 6 words of the parent reference.
      for (const [pStart, pEnd] of parentSpans) {
        const gap = insultStart > pEnd ? insultStart - pEnd : pStart - insultEnd;
        if (gap <= 6) return true;
      }
    }
  }
  return false;
}

/**
 * Enforce the guard for one group message.
 * Returns true when the message was handled (warned/kicked).
 * group: the per-group settings object (mutated + saved via save()).
 */
export async function enforceParentGuard({ sock, jid, sender, msg, text, group, save, isOwner, numberOf }) {
  if (!group?.antiparentabuse || isOwner) return false;
  if (!isParentAbuse(text)) return false;

  let admins = [];
  let botIsAdmin = false;
  let meta = null;
  try {
    meta = await getGroupMetadata(sock, jid);
    admins = meta.participants.filter((p) => p.admin).map((p) => p.id);
    const botId = sock.user?.id?.replace(/:\d+@/, '@');
    botIsAdmin = admins.includes(botId);
  } catch { /* metadata unavailable: still warn, skip delete/kick */ }

  // Group admins are exempt.
  if (admins.includes(sender)) return false;

  if (botIsAdmin) {
    try { await sock.sendMessage(jid, { delete: msg.key }); } catch { /* ignore */ }
  }

  group.parentWarnings ||= {};
  group.parentWarnings[sender] = (group.parentWarnings[sender] || 0) + 1;
  const count = group.parentWarnings[sender];
  save?.();

  const tag = taggedMention(sender, meta, group.adminbadge !== false, numberOf);
  await sock.sendMessage(jid, {
    text: `⚠️ ${tag}, abusing someone's parents is not allowed here. Warning ${count}/3.`,
    mentions: [sender],
  });

  if (count >= 3) {
    if (botIsAdmin) {
      let kicked = false;
      try {
        await sock.groupParticipantsUpdate(jid, [sender], 'remove');
        kicked = true;
      } catch { /* ignore */ }
      if (kicked) {
        delete group.parentWarnings[sender];
        save?.();
        await sock.sendMessage(jid, {
          text: `🚫 ${tag} reached 3 parent-abuse warnings and has been removed from the group.`,
          mentions: [sender],
        });
      }
    } else {
      await sock.sendMessage(jid, {
        text: `🚫 ${tag} has reached 3 parent-abuse warnings. Make the bot a group admin so it can remove offenders.`,
        mentions: [sender],
      });
    }
  }
  return true;
}
