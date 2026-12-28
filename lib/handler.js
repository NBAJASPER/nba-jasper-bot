import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { registry, menuText, menuHeaderText, prefix } from '../commands/index.js';
import { groupSettings, isPremium, addXp, withSettings } from './settings.js';
import { handleOrderMessage, pendingOrders } from './orders.js';
import { autoReplyFor } from './autoreply.js';
import { enforceParentGuard } from './parentguard.js';
import { sleep, numberOf } from './utils.js';

const BAD_WORDS = ['fuck', 'bitch', 'bastard', 'idiot', 'stupid fool'];

export function extractText(msg) {
  const m = msg.message;
  if (!m) return '';
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  ).trim();
}

/**
 * Shared command handler for the single-bot mode (index.js) and the
 * multi-tenant pairing server (pairing/server.js).
 * ownerNumber: the number that owns this bot instance.
 * settings/save: per-instance settings object and its save function.
 */
export function createHandler({ ownerNumber, settings, save, startedAt = Date.now() }) {
  const lastCommandAt = new Map();
  const sentIds = new Set();
  const floodLog = new Map();
  const lastAutoReplyAt = new Map();
  const mode = () => settings.mode || config.mode;
  const orderKey = (sender) => `${ownerNumber}:${sender}`;

  function attach(sock) {
    const scheduleTimer = setInterval(async () => {
      const now = Date.now();
      const due = (settings.schedules || []).filter((s) => s.at <= now);
      if (!due.length) return;
      settings.schedules = settings.schedules.filter((s) => s.at > now);
      save();
      for (const item of due) {
        try {
          const sent = await sock.sendMessage(item.jid, { text: `⏰ *Scheduled message:*\n${item.text}` });
          if (sent?.key?.id) sentIds.add(sent.key.id);
        } catch { /* ignore */ }
      }
    }, 30000);
    scheduleTimer.unref?.();

    sock.ev.on('call', async (calls) => {
      if (!settings.anticall) return;
      for (const call of calls) {
        if (call.status === 'offer') {
          try { await sock.rejectCall(call.id, call.from); } catch { /* ignore */ }
        }
      }
    });

    sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
      await withSettings(settings, save, async () => {
        const g = groupSettings(id);
        try {
          let groupName = 'the group';
          try { groupName = (await sock.groupMetadata(id)).subject || groupName; } catch { /* ignore */ }
          if (action === 'add' && g.welcome) {
            for (const p of participants) {
              const text = g.welcomeText
                ? g.welcomeText.replaceAll('@user', `@${numberOf(p)}`).replaceAll('@group', groupName)
                : `👋 Welcome @${numberOf(p)} to *${groupName}*! Read group rules, no spam, enjoy 🎮\nType ${prefix()}menu to see bot commands.`;
              await sock.sendMessage(id, { text, mentions: [p] });
            }
          }
          if (action === 'remove' && g.goodbye) {
            for (const p of participants) {
              const text = g.goodbyeText
                ? g.goodbyeText.replaceAll('@user', `@${numberOf(p)}`).replaceAll('@group', groupName)
                : `👋 @${numberOf(p)} has left *${groupName}*. Goodbye!`;
              await sock.sendMessage(id, { text, mentions: [p] });
            }
          }
        } catch { /* ignore */ }
      });
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        try {
          await handleMessage(sock, msg);
        } catch (e) {
          console.error('Handler error:', e.message);
        }
      }
    });
  }

async function handleMessage(sock, msg) {
  return withSettings(settings, save, () => handleInner(sock, msg));
}

async function handleInner(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  if (sentIds.has(msg.key.id)) return;

  const isGroup = jid.endsWith('@g.us');
  const sender = isGroup ? msg.key.participant : jid;
  if (!sender) return;
  const fromMe = Boolean(msg.key.fromMe);
  const isOwner = sender === `${ownerNumber}@s.whatsapp.net` || (fromMe && numberOf(sock.user?.id || '') === ownerNumber);
  const text = extractText(msg);
  if (!text) return;

  if (settings.autoread && !fromMe) {
    try { await sock.readMessages([msg.key]); } catch { /* ignore */ }
  }

  // group protection: anti-parent-abuse, antispam flood + antibadword
  // (non-admin senders; admins/owner exempt inside the guard)
  if (isGroup && !fromMe && !isOwner) {
    const g = groupSettings(jid);
    if (g.antiparentabuse && !text.startsWith(prefix())) {
      const handled = await enforceParentGuard({
        sock, jid, sender, msg, text, group: g, save, isOwner, numberOf,
      });
      if (handled) return;
    }
    const nowTs = Date.now();
    if (g.antispam) {
      const log = (floodLog.get(sender) || []).filter((ts) => nowTs - ts < 10000);
      log.push(nowTs);
      floodLog.set(sender, log);
      if (log.length > 6) {
        floodLog.set(sender, []);
        try {
          const meta = await sock.groupMetadata(jid);
          const admins = meta.participants.filter((x) => x.admin).map((x) => x.id);
          const botId = sock.user?.id?.replace(/:\d+@/, '@');
          if (admins.includes(botId) && !admins.includes(sender)) {
            await sock.sendMessage(jid, { delete: msg.key });
            await sock.sendMessage(jid, { text: `🛡️ @${numberOf(sender)} please stop flooding the group.`, mentions: [sender] });
            return;
          }
        } catch { /* ignore */ }
      }
    }
    if (g.antibadword && BAD_WORDS.some((w) => text.toLowerCase().includes(w))) {
      try {
        const meta = await sock.groupMetadata(jid);
        const admins = meta.participants.filter((x) => x.admin).map((x) => x.id);
        const botId = sock.user?.id?.replace(/:\d+@/, '@');
        if (admins.includes(botId) && !admins.includes(sender)) {
          await sock.sendMessage(jid, { delete: msg.key });
          await sock.sendMessage(jid, { text: `🤬 @${numberOf(sender)} bad words are not allowed here.`, mentions: [sender] });
          return;
        }
      } catch { /* ignore */ }
    }
  }

  // antilink (group, non-admin senders)
  if (isGroup && !fromMe && groupSettings(jid).antilink && /https?:\/\/|chat\.whatsapp\.com/i.test(text)) {
    try {
      const meta = await sock.groupMetadata(jid);
      const admins = meta.participants.filter((p) => p.admin).map((p) => p.id);
      const botId = sock.user?.id?.replace(/:\d+@/, '@');
      if (admins.includes(botId) && !admins.includes(sender) && !isOwner) {
        await sock.sendMessage(jid, { delete: msg.key });
        await sock.sendMessage(jid, { text: `⚠️ @${numberOf(sender)} links are not allowed in this group.`, mentions: [sender] });
        return;
      }
    } catch { /* ignore */ }
  }

  // antitag: delete mass-tag messages from non-admins
  if (isGroup && !fromMe && !isOwner && groupSettings(jid).antitag) {
    const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    if (mentioned.length > 5) {
      try {
        const meta = await sock.groupMetadata(jid);
        const admins = meta.participants.filter((x) => x.admin).map((x) => x.id);
        const botId = sock.user?.id?.replace(/:\d+@/, '@');
        if (admins.includes(botId) && !admins.includes(sender)) {
          await sock.sendMessage(jid, { delete: msg.key });
          await sock.sendMessage(jid, { text: `🏷️ @${numberOf(sender)} mass tagging is not allowed here.`, mentions: [sender] });
          return;
        }
      } catch { /* ignore */ }
    }
  }

  const reply = async (content, opts = {}) => {
    if (settings.autotyping) {
      try { await sock.sendPresenceUpdate('composing', jid); await sleep(600); } catch { /* ignore */ }
    }
    const sent = await sock.sendMessage(jid, { text: content, ...opts }, { quoted: msg });
    if (sent?.key?.id) sentIds.add(sent.key.id);
    return sent;
  };

  const send = async (content, opts = {}) => {
    const sent = await sock.sendMessage(jid, content, { quoted: msg, ...opts });
    if (sent?.key?.id) sentIds.add(sent.key.id);
    return sent;
  };

  const ctx = {
    sock, msg, jid, sender, isGroup, isOwner, fromMe, settings, startedAt, reply, send,
    prefix: prefix(),
    ownerNumber,
    orderKey: orderKey(sender),
    isPremium: isOwner || isPremium(sender),
    args: [], text: '', command: '',
    showMenu: async (textOnly = false) => {
      // Full straight-line menu: banner image with a short header caption,
      // then the complete command list as a text message. No numbering,
      // no reply-with-a-number step. .menu2 sends the full list text only.
      let header = menuHeaderText(mode());
      let full = menuText(startedAt, mode());
      const custom = settings.customMenu?.[sender];
      if (custom?.name) {
        header = header.replace(/\*🎮🔥 .* 🔥🎮\*/, `*🎮🔥 ${custom.name} 🔥🎮*`);
        full = full.replace(/\*🎮🔥 .* 🔥🎮\*/, `*🎮🔥 ${custom.name} 🔥🎮*`);
      }
      if (custom?.text) full += `\n\n✨ ${custom.text}`;
      // WhatsApp messages have a length limit, so send the full straight
      // list in consecutive chunks (still one list, no numbering).
      const sendFullMenu = async () => {
        const chunks = [];
        let chunk = '';
        for (const line of full.split('\n')) {
          if (chunk.length + line.length + 1 > 3500 && chunk) { chunks.push(chunk); chunk = ''; }
          chunk += (chunk ? '\n' : '') + line;
        }
        if (chunk) chunks.push(chunk);
        let last = null;
        for (const part of chunks) last = await reply(part);
        return last;
      };
      if (!textOnly) {
        try {
          const banner = fs.readFileSync(path.join(process.cwd(), 'assets', 'menu-banner.webp'));
          await send({ image: banner, caption: header });
          return sendFullMenu();
        } catch { /* fall back to text menu */ }
      }
      return sendFullMenu();
    },
  };

  // banned users get nothing (owner exempt)
  if (!isOwner && settings.banned.includes(sender)) return;

  // maintenance mode: only the owner can use the bot
  if (settings.maintenance && !isOwner) return;

  // mode gate
  const m = mode();
  if (m === 'self' && !fromMe) return;
  if (m === 'private' && !isOwner) return;
  if (fromMe && m === 'public' && !isOwner) return; // in public mode, if the bot number is not the owner, ignore its own messages

  const pfx = prefix();

  // guided store order flow consumes plain replies
  if (pendingOrders.has(orderKey(sender)) && !text.startsWith(pfx)) {
    const out = handleOrderMessage(orderKey(sender), text);
    if (out) { await reply(out); return; }
  }

  if (!text.startsWith(pfx)) {
    // store keyword auto-reply (inbound only, rate-limited)
    const customMap = settings.customReplies?.[ownerNumber] || {};
    const customHit = Object.entries(customMap).find(([k]) => text.toLowerCase().includes(k));
    if (customHit && !fromMe && Date.now() - (lastAutoReplyAt.get(sender) || 0) > 10000) {
      lastAutoReplyAt.set(sender, Date.now());
      await reply(customHit[1]);
      return;
    }
    const autoreplyOn = settings.autoreply === null ? m === 'public' : settings.autoreply;
    if (autoreplyOn && !fromMe && Date.now() - (lastAutoReplyAt.get(sender) || 0) > 30000) {
      const out = autoReplyFor(text);
      if (out) { lastAutoReplyAt.set(sender, Date.now()); await reply(out); }
    }
    return;
  }

  // rate limit
  const now = Date.now();
  if (now - (lastCommandAt.get(sender) || 0) < 1500) return;
  lastCommandAt.set(sender, now);

  const body = text.slice(pfx.length).trim();
  const [rawCommand, ...args] = body.split(/\s+/);
  const commandName = (rawCommand || '').toLowerCase();
  const command = registry.get(commandName);
  if (!command) {
    if (isOwner) await reply(`❓ Unknown command: ${pfx}${commandName}\nType ${pfx}menu.`);
    return;
  }

  ctx.args = args;
  ctx.text = args.join(' ');
  ctx.command = commandName;

  if (command.ownerOnly && !isOwner) return reply('👑 Only the owner can use this command.');
  if (command.groupOnly && !isGroup) return reply('👥 This command is for groups only.');
  if (command.premium && !ctx.isPremium) {
    return reply(`👑 *Premium command.* ${pfx}${command.name} is for premium users. Type ${pfx}premium for features and pricing (₦1,000/30 days), pay OPay 9150984798 (Mubarak Ibrahim), send the screenshot to ${config.store.whatsapp}, then ${pfx}redeem your code.`);
  }

  await command.run(ctx);
  const profile = addXp(sender, 5);
  if (profile.leveled && !fromMe) {
    try { await reply(`⭐ Level up! You are now *Level ${profile.level}*.`); } catch { /* ignore */ }
  }
}


  return { attach, handleMessage };
}
