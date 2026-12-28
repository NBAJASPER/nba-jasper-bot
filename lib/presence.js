import { normalizePresenceSettings, saveSettings } from './settings.js';

// Chat-type words accepted by the presence toggle commands.
// gc/group = group chat, private/dm/pc = private chat.
const GC_WORDS = new Set(['gc', 'group', 'groups']);
const PRIVATE_WORDS = new Set(['private', 'dm', 'pc', 'pm', 'chat']);

/**
 * Build an on/off/status command handler for a presence feature that can be
 * toggled separately for group chat (gc) and private chat.
 *
 *   .autotyping on/off            -> both chat types
 *   .autotyping gc on/off         -> group chats only (alias: group)
 *   .autotyping private on/off    -> private chats only (aliases: dm, pc)
 *   .autotyping status            -> show current settings (also: no args)
 */
export function presenceToggle({ command, gcKey, privateKey, label, emoji }) {
  const statusText = (settings) =>
    `${emoji} *${label}*\n` +
    `👥 Group chat (gc): *${settings[gcKey] ? 'ON' : 'OFF'}*\n` +
    `💬 Private chat: *${settings[privateKey] ? 'ON' : 'OFF'}*\n` +
    `Use: .${command} on/off · .${command} gc on/off · .${command} private on/off`;

  return async (ctx) => {
    normalizePresenceSettings(ctx.settings);
    const args = (ctx.args || []).map((a) => String(a).toLowerCase());
    const [first, second] = args;

    if (!first || first === 'status') return ctx.reply(statusText(ctx.settings));

    // .cmd on/off  -> both chat types
    if (first === 'on' || first === 'off') {
      const value = first === 'on';
      ctx.settings[gcKey] = value;
      ctx.settings[privateKey] = value;
      saveSettings();
      return ctx.reply(`${emoji} ${label} is now *${value ? 'ON' : 'OFF'}* for group and private chats.\n${statusText(ctx.settings)}`);
    }

    // .cmd gc/group/private/dm/pc on/off  -> one chat type
    const isGc = GC_WORDS.has(first);
    const isPrivate = PRIVATE_WORDS.has(first);
    if ((isGc || isPrivate) && (second === 'on' || second === 'off')) {
      const value = second === 'on';
      ctx.settings[isGc ? gcKey : privateKey] = value;
      saveSettings();
      return ctx.reply(
        `${emoji} ${label} is now *${value ? 'ON' : 'OFF'}* for ${isGc ? 'group chats (gc)' : 'private chats'}.\n${statusText(ctx.settings)}`,
      );
    }

    return ctx.reply(`Usage: .${command} on/off · .${command} gc on/off · .${command} private on/off · .${command} status\n${statusText(ctx.settings)}`);
  };
}

/** Is a per-chat-type presence feature enabled for this chat? */
export function presenceEnabled(settings, gcKey, privateKey, isGroup) {
  return Boolean(isGroup ? settings[gcKey] : settings[privateKey]);
}

export const GHOST_KEYS = ['autoread','bluetickGc','bluetickPrivate','alwaysOnlineGc','alwaysOnlinePrivate','autotypingGc','autotypingPrivate'];
/** Ghost on: snapshot presence settings, force read/online/typing off. Off: restore snapshot. */
export function setGhost(settings, on) {
  normalizePresenceSettings(settings);
  if (on) {
    if (!settings.ghost) settings.ghostSnapshot = Object.fromEntries(GHOST_KEYS.map(k=>[k,Boolean(settings[k])]));
    settings.ghost = true;
    for (const k of GHOST_KEYS) settings[k] = false;
  } else {
    const snap = settings.ghostSnapshot || {};
    for (const k of GHOST_KEYS) if (Object.hasOwn(snap,k)) settings[k] = Boolean(snap[k]);
    settings.ghost = false;
    settings.ghostSnapshot = null;
  }
  return settings.ghost;
}
