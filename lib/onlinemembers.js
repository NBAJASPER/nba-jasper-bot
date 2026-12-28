// Online-members tracking for groups.
//
// WhatsApp does not provide a complete "who is online" list. What a bot
// can see is presence updates (available / composing / recording /
// unavailable) for people it has subscribed to, and only when that
// person's privacy settings share their presence. So this tracker keeps
// the last presence seen per member and answers honestly from that:
// "Only members whose WhatsApp shows presence can be listed."

import { numberOf } from './utils.js';
import { getGroupMetadata } from './groupmeta.js';
import { taggedMention } from './adminbadge.js';

export const ONLINE_TRIGGERS = new Set([
  'who dey online',
  'who is online',
  "who's online",
  'whos online',
  'who online',
]);

/** Normalize a message for trigger matching (case/punctuation-insensitive). */
export function normalizeTrigger(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[?!.,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isOnlineTrigger(text) {
  return ONLINE_TRIGGERS.has(normalizeTrigger(text));
}

// How long a presence stays believable without a fresh update.
const TTL_MS = {
  composing: 90 * 1000, // typing stops quickly
  recording: 90 * 1000,
  available: 15 * 60 * 1000, // online, until an 'unavailable' arrives
};
const ONLINE_PRESENCES = new Set(['available', 'composing', 'recording']);
const TYPING_PRESENCES = new Set(['composing', 'recording']);
const RATE_LIMIT_MS = 30 * 1000; // one online-list reply per group per 30s
const RESUBSCRIBE_MS = 5 * 60 * 1000; // presence subscriptions expire

const cleanJid = (jid = '') => String(jid).replace(/:\d+@/, '@');
// Memory caps for long-running bots: presence state is disposable, so the
// oldest entries are dropped instead of growing without bound.
const MAX_GROUPS = 1000;
const MAX_PRESENCES = 10000;
function cap(map, max) { while (map.size > max) map.delete(map.keys().next().value); }

export function createOnlineTracker({ now = () => Date.now() } = {}) {
  // groupJid -> Map(participantJid -> { presence, at, lastSeen })
  const byGroup = new Map();
  // participantJid -> { presence, at, lastSeen } (presence events that
  // arrive outside a group context still count for their groups)
  const globalPresence = new Map();
  const lastReplyAt = new Map(); // groupJid -> timestamp
  const lastSubscribeAt = new Map(); // groupJid -> timestamp
  const knownGroups = new Map(); // groupJid -> Set(participantJid)

  function recordPresence(chatJid, participantJid, presence, lastSeen) {
    const participant = cleanJid(participantJid);
    if (!participant.endsWith('@s.whatsapp.net') || !presence) return;
    const entry = { presence, at: now(), lastSeen: lastSeen || null };
    globalPresence.set(participant, entry);
    cap(globalPresence, MAX_PRESENCES);
    if (chatJid && chatJid.endsWith('@g.us')) {
      if (!byGroup.has(chatJid)) byGroup.set(chatJid, new Map());
      byGroup.get(chatJid).set(participant, entry);
      if (!knownGroups.has(chatJid)) knownGroups.set(chatJid, new Set());
      knownGroups.get(chatJid).add(participant);
      cap(byGroup, MAX_GROUPS); cap(knownGroups, MAX_GROUPS);
      cap(lastReplyAt, MAX_GROUPS); cap(lastSubscribeAt, MAX_GROUPS);
    }
  }

  /** Handle a Baileys 'presence.update' event: { id, presences }. */
  function handlePresenceUpdate({ id, presences } = {}) {
    for (const [participant, info] of Object.entries(presences || {})) {
      recordPresence(id, participant, info?.lastKnownPresence, info?.lastSeen);
    }
  }

  function isFresh(entry) {
    if (!entry || !ONLINE_PRESENCES.has(entry.presence)) return false;
    return now() - entry.at <= (TTL_MS[entry.presence] || 0);
  }

  /**
   * Members of a group currently known online/typing.
   * participantIds (optional): current group members to intersect with;
   * without it, everyone ever seen in this group is considered.
   */
  function listOnline(groupJid, participantIds) {
    const candidates = new Map();
    for (const [jid, entry] of byGroup.get(groupJid) || []) candidates.set(jid, entry);
    const ids = participantIds?.length
      ? participantIds.map(cleanJid)
      : [...(knownGroups.get(groupJid) || [])];
    for (const jid of ids) {
      const global = globalPresence.get(jid);
      const existing = candidates.get(jid);
      if (global && (!existing || global.at > existing.at)) candidates.set(jid, global);
    }
    const allowed = participantIds?.length ? new Set(ids) : null;
    const online = [];
    const typing = [];
    for (const [jid, entry] of candidates) {
      if (allowed && !allowed.has(jid)) continue;
      if (!isFresh(entry)) continue;
      online.push(jid);
      if (TYPING_PRESENCES.has(entry.presence)) typing.push(jid);
    }
    online.sort();
    typing.sort();
    return { online, typing };
  }

  /**
   * English reply text + mentions for a group.
   * badgeMeta (group metadata) + adminBadge: when the group's
   * .adminbadge is ON, creator/admins in the list get 👑/🛡️.
   * rankEmojiFor(jid): optional tenure-rank emoji shown after the tag.
   */
  function formatOnline(groupJid, participantIds, { badgeMeta = null, adminBadge = false, rankEmojiFor = null } = {}) {
    const { online, typing } = listOnline(groupJid, participantIds);
    if (!online.length) {
      return {
        text: '🟢 No presence seen yet, so I cannot tell who is online right now. Try again shortly.\nOnly members whose WhatsApp shows presence can be listed.',
        mentions: [],
        online,
        typing,
      };
    }
    const tag = (j) => {
      const emoji = rankEmojiFor ? rankEmojiFor(j) : '';
      return taggedMention(j, badgeMeta, adminBadge, numberOf) + (emoji ? ` ${emoji}` : '');
    };
    let text = `🟢 *Online now (${online.length}):*\n${online.map(tag).join('\n')}`;
    if (typing.length) {
      text += `\n\n✍️ *Typing now (${typing.length}):*\n${typing.map(tag).join('\n')}`;
    }
    text += '\n\nOnly members whose WhatsApp shows presence can be listed.';
    return { text, mentions: online, online, typing };
  }

  /** 30s per-group rate limit shared by the phrase trigger and command. */
  function tryAcquireReply(groupJid) {
    const last = lastReplyAt.get(groupJid) || 0;
    if (now() - last < RATE_LIMIT_MS) return false;
    lastReplyAt.set(groupJid, now());
    return true;
  }

  /** Subscribe to presence for a group's participants (throttled). */
  async function subscribeGroup(sock, groupJid, participantIds, { force = false } = {}) {
    if (!sock?.presenceSubscribe || !groupJid?.endsWith('@g.us')) return;
    if (!force && now() - (lastSubscribeAt.get(groupJid) || 0) < RESUBSCRIBE_MS) return;
    lastSubscribeAt.set(groupJid, now());
    let ids = (participantIds || []).map(cleanJid).filter((j) => j.endsWith('@s.whatsapp.net'));
    if (!ids.length && sock.groupMetadata) {
      try {
        const meta = await getGroupMetadata(sock, groupJid);
        ids = (meta.participants || []).map((p) => cleanJid(p.id)).filter((j) => j.endsWith('@s.whatsapp.net'));
      } catch { /* ignore */ }
    }
    if (!knownGroups.has(groupJid)) knownGroups.set(groupJid, new Set());
    for (const id of ids) knownGroups.get(groupJid).add(id);
    // Presence is subscribed per user, not per group.
    for (const id of ids) {
      try { await sock.presenceSubscribe(id); } catch { /* ignore */ }
    }
  }

  /** Subscribe to every group the bot is in (on connect / periodically). */
  async function subscribeAllGroups(sock) {
    if (!sock?.groupFetchAllParticipating) return;
    let groups = {};
    try { groups = await sock.groupFetchAllParticipating(); } catch { return; }
    for (const [groupJid, meta] of Object.entries(groups || {})) {
      const ids = (meta?.participants || []).map((p) => p.id);
      await subscribeGroup(sock, groupJid, ids, { force: true });
    }
  }

  /** Wire presence events + subscriptions onto a Baileys socket. */
  function attach(sock) {
    const onPresence = (update) => {
      try { handlePresenceUpdate(update); } catch { /* ignore */ }
    };
    const onConnection = ({ connection }) => {
      if (connection === 'open') subscribeAllGroups(sock).catch(() => {});
    };
    const onParticipants = ({ id, participants, action }) => {
      if (action === 'add' && participants?.length) {
        subscribeGroup(sock, id, participants, { force: true }).catch(() => {});
      }
    };
    sock.ev.on('presence.update', onPresence);
    sock.ev.on('connection.update', onConnection);
    sock.ev.on('group-participants.update', onParticipants);
    // Presence subscriptions expire, so refresh them periodically.
    const timer = setInterval(() => { subscribeAllGroups(sock).catch(() => {}); }, RESUBSCRIBE_MS);
    timer.unref?.();
    // Detach on socket close/reconnect so intervals and listeners from a
    // dead socket never accumulate or fire twice.
    return function detach() {
      clearInterval(timer);
      sock.ev.off?.('presence.update', onPresence);
      sock.ev.off?.('connection.update', onConnection);
      sock.ev.off?.('group-participants.update', onParticipants);
    };
  }

  return {
    attach,
    recordPresence,
    handlePresenceUpdate,
    listOnline,
    formatOnline,
    tryAcquireReply,
    subscribeGroup,
    subscribeAllGroups,
  };
}
