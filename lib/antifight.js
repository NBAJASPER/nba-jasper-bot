// Anti-fight group calm guard.
//
// When members start insulting each other in a group (insults from 2+
// different members within 2 minutes, or 4+ insult messages in
// 2 minutes), the bot first sends one calm message tagging the members
// involved. If insults continue within 5 minutes of that warning, the
// group is switched to admin-only sending for 5 minutes (when the bot
// is a group admin), then automatically reopened. Group admins and the
// bot owner are exempt and never counted.

import { taggedMention } from './adminbadge.js';

const INSULTS = [
  // antibadword list (handler BAD_WORDS) + common English insults
  'fuck', 'fucking', 'bitch', 'bastard', 'idiot', 'stupid fool',
  'stupid', 'fool', 'foolish', 'useless', 'worthless', 'whore',
  'prostitute', 'slut', 'witch', 'mad', 'crazy', 'insane', 'animal',
  'dog', 'goat', 'pig', 'dirty', 'ugly', 'beggar', 'thief', 'criminal',
  'motherfucker', 'son of a bitch', 'shameless', 'nonsense', 'rubbish',
  'trash', 'hopeless', 'senseless', 'brainless', 'retard', 'moron',
  'dumb', 'lazy', 'jobless', 'failure', 'disgrace', 'shut up',
  'no sense', 'no get sense', 'head no correct', 'thunder fire',
  'ogun kill', 'god punish',
  // Nigerian Pidgin
  'ashawo', 'olosho', 'werey', 'mumu', 'ode', 'kolo', 'craze',
  'oloshi', 'oloriburuku', 'oniranu', 'dey mad', 'don mad',
  'na fool', 'na mumu', 'na werey', 'na ode', 'na animal', 'na goat',
];

function normalize(text) {
  return ` ${String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** True when the text contains an insult/abuse word or phrase. */
export function isInsultMessage(text) {
  const t = normalize(text);
  if (!t.trim()) return false;
  return INSULTS.some((w) => t.includes(` ${w} `));
}

/**
 * Create the anti-fight tracker. One instance per bot instance; state is
 * kept per group in memory.
 *
 * Options (mainly for tests): windowMs, calmWindowMs, muteMs, now,
 * setTimer/clearTimer.
 */
export function createAntiFight({
  windowMs = 2 * 60 * 1000, // insult exchange window
  calmWindowMs = 5 * 60 * 1000, // escalation + calm cooldown window
  muteMs = 5 * 60 * 1000, // admin-only duration
  now = () => Date.now(),
  setTimer = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
  clearTimer = (t) => clearTimeout(t),
} = {}) {
  const groups = new Map(); // jid -> state

  function stateOf(jid) {
    let s = groups.get(jid);
    if (!s) {
      s = { events: [], calmAt: 0, lastCalmAt: 0, mutedUntil: 0, timer: null, notAdminWarned: false };
      groups.set(jid, s);
      // Memory cap: forget the oldest quiet groups first (never a muted one).
      if (groups.size > 1000) {
        for (const [k, v] of groups) {
          if (groups.size <= 1000) break;
          if (k !== jid && !v.timer && v.mutedUntil <= now()) groups.delete(k);
        }
      }
    }
    return s;
  }

  /**
   * Feed one group message. Returns { action } where action is
   * 'calm' | 'mute' | 'warn-not-admin' | null.
   * admins: array of admin jids; botIsAdmin: boolean.
   */
  async function handle({ sock, jid, sender, text, group, admins = [], botIsAdmin = false, isOwner = false, numberOf, badgeMeta = null }) {
    if (!group || group.antifight === false) return { action: null };
    if (isOwner || admins.includes(sender)) return { action: null }; // exempt, never counted
    if (!isInsultMessage(text)) return { action: null };

    const s = stateOf(jid);
    const t = now();
    if (s.mutedUntil > t) return { action: null }; // already admin-only

    // Escalation: insults continued after the calm warning.
    if (s.calmAt && t - s.calmAt <= calmWindowMs) {
      if (!botIsAdmin) {
        if (s.notAdminWarned) return { action: null }; // warn once, no spam
        s.notAdminWarned = true;
        try {
          await sock.sendMessage(jid, {
            text: '🕊️ Please stop the insults. Make the bot a group admin so it can switch the group to admin-only messages when a fight continues.',
          });
        } catch { /* ignore */ }
        return { action: 'warn-not-admin' };
      }
      s.calmAt = 0;
      s.events = [];
      s.notAdminWarned = false;
      s.mutedUntil = t + muteMs;
      try { await sock.groupSettingUpdate(jid, 'announcement'); } catch { /* ignore */ }
      try {
        await sock.sendMessage(jid, {
          text: `🔇 The insults continued, so only admins can send messages for ${Math.round(muteMs / 60000)} minutes. Please calm down — the group will reopen automatically.`,
        });
      } catch { /* ignore */ }
      if (s.timer) clearTimer(s.timer);
      s.timer = setTimer(async () => {
        s.timer = null;
        s.mutedUntil = 0;
        s.events = [];
        try { await sock.groupSettingUpdate(jid, 'not_announcement'); } catch { /* ignore */ }
        try {
          await sock.sendMessage(jid, { text: '🔊 The group is open again — everyone can send messages. Please keep it respectful. 🕊️' });
        } catch { /* ignore */ }
      }, muteMs);
      return { action: 'mute' };
    }
    s.calmAt = 0; // calm window expired

    // Record and check for a heated exchange.
    s.events = s.events.filter((e) => t - e.at <= windowMs);
    s.events.push({ sender, at: t });
    const involved = [...new Set(s.events.map((e) => e.sender))];
    const heated = involved.length >= 2 || s.events.length >= 4;
    if (!heated) return { action: null };

    // Cooldown: at most one calm message per calmWindowMs.
    if (t - s.lastCalmAt < calmWindowMs) return { action: null };
    s.lastCalmAt = t;
    s.calmAt = t;
    s.notAdminWarned = false;
    const tags = involved.map((j) => taggedMention(j, badgeMeta, group.adminbadge !== false, numberOf)).join(' ');
    try {
      await sock.sendMessage(jid, {
        text: `🕊️ ${tags}, please calm down. No insults here — respect each other or take it to private chat. Next round, only admins will be able to send messages for ${Math.round(muteMs / 60000)} minutes.`,
        mentions: involved,
      });
    } catch { /* ignore */ }
    return { action: 'calm' };
  }

  return { handle, _groups: groups };
}
