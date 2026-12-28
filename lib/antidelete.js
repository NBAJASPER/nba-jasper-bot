import { presenceEnabled } from './presence.js';
import { numberOf } from './utils.js';
import { getGroupMetadata } from './groupmeta.js';

// Anti-delete: cache incoming messages while the feature is ON for that
// chat type, and when someone deletes ("revokes") a cached message, forward
// the recovered content privately to the owner. Only messages received
// while the bot is online (and anti-delete is on for that chat type) and
// still in the cache can be recovered. View-once messages are never cached.

export const ANTIDELETE_MAX_MESSAGES = 500;
export const ANTIDELETE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ANTIDELETE_MAX_MEDIA_BYTES = 16 * 1024 * 1024; // per file
export const ANTIDELETE_MAX_CACHE_BYTES = 64 * 1024 * 1024; // total media in RAM

const MEDIA_TYPES = {
  imageMessage: 'image',
  videoMessage: 'video',
  audioMessage: 'audio',
  stickerMessage: 'sticker',
  documentMessage: 'document',
};

/** Unwrap ephemeral / document-with-caption wrappers. Flags view-once. */
export function unwrapMessage(message) {
  let content = message || {};
  let viewOnce = false;
  for (let i = 0; i < 5; i++) {
    if (content.ephemeralMessage?.message) { content = content.ephemeralMessage.message; continue; }
    if (content.viewOnceMessage?.message) { viewOnce = true; content = content.viewOnceMessage.message; continue; }
    if (content.viewOnceMessageV2?.message) { viewOnce = true; content = content.viewOnceMessageV2.message; continue; }
    if (content.viewOnceMessageV2Extension?.message) { viewOnce = true; content = content.viewOnceMessageV2Extension.message; continue; }
    if (content.documentWithCaptionMessage?.message) { content = content.documentWithCaptionMessage.message; continue; }
    break;
  }
  return { content, viewOnce };
}

export function antiDeleteText(content) {
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    ''
  ).trim();
}

function mediaOf(content) {
  for (const [key, type] of Object.entries(MEDIA_TYPES)) {
    const node = content[key];
    if (node) {
      const size = Number(node.fileLength?.toNumber?.() ?? node.fileLength ?? 0) || 0;
      return {
        type,
        mimetype: node.mimetype || undefined,
        fileName: node.fileName || undefined,
        ptt: Boolean(node.ptt),
        size,
        buffer: null,
      };
    }
  }
  return null;
}

/** Is this message a "delete for everyone" (revoke) protocol message? */
export function deleteInfo(msg) {
  const { content } = unwrapMessage(msg?.message);
  const proto = content.protocolMessage;
  if (!proto) return null;
  // Baileys proto enum: REVOKE = 0 (also seen as the string 'REVOKE').
  if (proto.type !== 0 && proto.type !== 'REVOKE') return null;
  return { originalId: proto.key?.id || null };
}

export function createAntiDeleteCache({
  maxMessages = ANTIDELETE_MAX_MESSAGES,
  ttlMs = ANTIDELETE_TTL_MS,
  maxCacheBytes = ANTIDELETE_MAX_CACHE_BYTES,
} = {}) {
  const entries = new Map(); // `${jid}:${id}` -> entry (insertion ordered)
  let mediaBytes = 0;

  const drop = (key) => {
    const entry = entries.get(key);
    if (!entry) return;
    if (entry.media?.buffer) mediaBytes -= entry.media.buffer.length;
    entries.delete(key);
  };

  const prune = (now = Date.now()) => {
    for (const [key, entry] of entries) {
      if (now - entry.cachedAt > ttlMs) drop(key);
    }
    while (entries.size > maxMessages) drop(entries.keys().next().value);
    while (mediaBytes > maxCacheBytes && entries.size) drop(entries.keys().next().value);
  };

  return {
    get size() { return entries.size; },
    set(key, entry) {
      drop(key);
      entries.set(key, entry);
      if (entry.media?.buffer) mediaBytes += entry.media.buffer.length;
      prune(entry.cachedAt);
    },
    addMedia(key, buffer) {
      const entry = entries.get(key);
      if (!entry?.media || entry.media.buffer) return;
      entry.media.buffer = buffer;
      mediaBytes += buffer.length;
      prune();
    },
    get(key) {
      prune();
      return entries.get(key) || null;
    },
    delete: drop,
    prune,
  };
}

async function defaultDownloadMedia(sock, msg) {
  const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
  return downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
}

export function createAntiDelete({ settings, ownerNumber, downloadMedia, cache } = {}) {
  const store = cache || createAntiDeleteCache();
  const download = downloadMedia || defaultDownloadMedia;
  const enabledFor = (isGroup) =>
    presenceEnabled(settings, 'antideleteGc', 'antideletePrivate', isGroup);
  const keyOf = (jid, id) => `${jid}:${id}`;

  /**
   * Cache an incoming message if anti-delete is on for its chat type.
   * The entry is stored synchronously; media downloads in the background
   * (entry.mediaPromise) so command handling is not delayed.
   */
  async function cacheMessage(sock, msg, { isGroup, sender, isOwner = false, fromMe = false } = {}) {
    const jid = msg?.key?.remoteJid;
    const id = msg?.key?.id;
    if (!jid || !id || fromMe || isOwner) return false; // own messages are not recovered
    if (!enabledFor(isGroup)) return false;
    if (deleteInfo(msg)) return false;

    const { content, viewOnce } = unwrapMessage(msg.message);
    if (viewOnce) return false; // never cache view-once media

    const text = antiDeleteText(content);
    const media = mediaOf(content);
    if (!text && !media) return false;

    const ts = Number(msg.messageTimestamp?.toNumber?.() ?? msg.messageTimestamp ?? 0);
    const entry = {
      jid,
      isGroup,
      sender,
      pushName: msg.pushName || '',
      text,
      media,
      mediaPromise: null,
      at: ts ? ts * 1000 : Date.now(),
      cachedAt: Date.now(),
    };
    store.set(keyOf(jid, id), entry);

    if (media && media.size <= ANTIDELETE_MAX_MEDIA_BYTES) {
      entry.mediaPromise = (async () => {
        try {
          const buffer = await download(sock, msg);
          if (buffer?.length && buffer.length <= ANTIDELETE_MAX_MEDIA_BYTES) {
            store.addMedia(keyOf(jid, id), buffer);
          }
        } catch { /* media expired/unavailable: text/metadata still recovered */ }
      })();
      // Fire-and-forget: media keeps downloading in the background;
      // handleDelete awaits entry.mediaPromise if a delete arrives.
    }
    return true;
  }

  /**
   * Handle a delete-for-everyone message. If the original was cached and
   * anti-delete is on for this chat type, forward it privately to the
   * owner (never back into the group/chat it was deleted from).
   */
  async function handleDelete(sock, msg, { isGroup, sender, isOwner = false, fromMe = false } = {}) {
    const info = deleteInfo(msg);
    if (!info?.originalId) return false;
    if (fromMe || isOwner) return false; // ignore the owner's own deletions
    if (!enabledFor(isGroup)) return false;

    const jid = msg.key.remoteJid;
    const entry = store.get(keyOf(jid, info.originalId));
    if (!entry) return false; // not cached (bot was offline / feature was off / expired)
    store.delete(keyOf(jid, info.originalId));
    if (entry.mediaPromise) { try { await entry.mediaPromise; } catch { /* ignore */ } }

    let chatName;
    if (entry.isGroup) {
      chatName = 'a group chat';
      try { chatName = (await getGroupMetadata(sock, entry.jid)).subject || chatName; } catch { /* ignore */ }
    } else {
      chatName = entry.pushName || `@${numberOf(entry.sender)}`;
    }
    const when = new Date(entry.at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' });
    const header =
      `🗑️ *Deleted message recovered*\n` +
      `${entry.isGroup ? '👥 Group' : '💬 Private chat'}: *${chatName}*\n` +
      `👤 From: @${numberOf(entry.sender)}${entry.pushName ? ` (${entry.pushName})` : ''}\n` +
      `🕐 Sent: ${when}`;
    const body = entry.text ? `\n\n${entry.text}` : '';
    const ownerJid = `${ownerNumber}@s.whatsapp.net`;
    const mentions = [entry.sender].filter((j) => j?.endsWith('@s.whatsapp.net'));

    const media = entry.media;
    if (media?.buffer) {
      if (media.type === 'audio' || media.type === 'sticker') {
        // Audio/sticker messages cannot carry a caption.
        await sock.sendMessage(ownerJid, { text: header + body, mentions });
        const payload = { [media.type]: media.buffer };
        if (media.type === 'audio') { payload.mimetype = media.mimetype || 'audio/ogg'; payload.ptt = media.ptt; }
        await sock.sendMessage(ownerJid, payload);
      } else {
        const payload = { [media.type]: media.buffer, caption: header + body, mentions };
        if (media.type === 'document') {
          payload.mimetype = media.mimetype || 'application/octet-stream';
          payload.fileName = media.fileName || 'deleted-file';
        }
        await sock.sendMessage(ownerJid, payload);
      }
    } else {
      const note = media
        ? `\n\n📎 _A ${media.type} was attached but could not be recovered${media.size > ANTIDELETE_MAX_MEDIA_BYTES ? ' (over the 16MB cache limit)' : ''}._`
        : '';
      await sock.sendMessage(ownerJid, { text: header + body + note, mentions });
    }
    return true;
  }

  return { cacheMessage, handleDelete, isDeleteMessage: (msg) => Boolean(deleteInfo(msg)), cache: store };
}
