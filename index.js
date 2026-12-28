import 'dotenv/config';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { config, ownerJid } from './config.js';
import { registry, menuText, categoryText, categories } from './commands/index.js';
import { loadSettings, groupSettings } from './lib/settings.js';
import { sleep, numberOf } from './lib/utils.js';

const startedAt = Date.now();
const settings = loadSettings();
const logger = pino({ level: 'silent' });

// anti-spam: one command per sender every 1.5s
const lastCommandAt = new Map();
// reply-with-number menu state: sender -> expiry time
const pendingMenu = new Map();
// ids of messages the bot sent, so it does not reply to itself
const sentIds = new Set();

const mode = () => settings.mode || config.mode;

function extractText(msg) {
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

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
  });

  // pairing-code login (if PAIRING_NUMBER set and never registered)
  if (config.pairingNumber && !sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(config.pairingNumber);
        console.log(`\n🔗 Pairing code for ${config.pairingNumber}: ${code}`);
        console.log('Enter it in WhatsApp → Linked devices → Link a device → Link with phone number.\n');
      } catch (e) {
        console.error('Pairing code failed, use QR instead:', e.message);
      }
    }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr && !config.pairingNumber) {
      console.log('\n📷 Scan this QR with WhatsApp → Linked devices → Link a device:\n');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      console.log(`✅ ${config.botName} connected. Mode: ${mode()} · Prefix: ${config.prefix}`);
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.log('🚪 Logged out. Delete ./session folder, then start again to pair fresh.');
        process.exit(0);
      }
      console.log('🔌 Connection closed, reconnecting in 5s...');
      setTimeout(startBot, 5000);
    }
  });

  // anticall
  sock.ev.on('call', async (calls) => {
    if (!settings.anticall) return;
    for (const call of calls) {
      if (call.status === 'offer') {
        try { await sock.rejectCall(call.id, call.from); } catch { /* ignore */ }
      }
    }
  });

  // welcome / goodbye
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    const g = groupSettings(id);
    try {
      if (action === 'add' && g.welcome) {
        for (const p of participants) {
          await sock.sendMessage(id, {
            text: `👋 Welcome @${numberOf(p)}! Read group rules, no spam, enjoy 🎮\nType ${config.prefix}menu to see bot commands.`,
            mentions: [p],
          });
        }
      }
      if (action === 'remove' && g.goodbye) {
        for (const p of participants) {
          await sock.sendMessage(id, { text: `👋 @${numberOf(p)} has left. Goodbye!`, mentions: [p] });
        }
      }
    } catch { /* ignore */ }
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

  return sock;
}

async function handleMessage(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  if (sentIds.has(msg.key.id)) return;

  const isGroup = jid.endsWith('@g.us');
  const sender = isGroup ? msg.key.participant : jid;
  if (!sender) return;
  const fromMe = Boolean(msg.key.fromMe);
  const isOwner = sender === ownerJid() || (fromMe && numberOf(sock.user?.id || '') === config.ownerNumber);
  const text = extractText(msg);
  if (!text) return;

  if (settings.autoread && !fromMe) {
    try { await sock.readMessages([msg.key]); } catch { /* ignore */ }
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

  const reply = async (content, opts = {}) => {
    if (settings.autotyping) {
      try { await sock.sendPresenceUpdate('composing', jid); await sleep(600); } catch { /* ignore */ }
    }
    const sent = await sock.sendMessage(jid, { text: content, ...opts }, { quoted: msg });
    if (sent?.key?.id) sentIds.add(sent.key.id);
    return sent;
  };

  const ctx = {
    sock, msg, jid, sender, isGroup, isOwner, fromMe, settings, startedAt, reply,
    args: [], text: '', command: '',
    showMenu: async () => { pendingMenu.set(sender, Date.now() + 120000); return reply(menuText(startedAt, mode())); },
    showCategory: async (i) => {
      const out = categoryText(i);
      return out ? reply(out) : reply(`Pick number 1-${categories.length}.`);
    },
  };

  // mode gate
  const m = mode();
  if (m === 'self' && !fromMe) return;
  if (m === 'private' && !isOwner) return;
  if (fromMe && m === 'public' && !isOwner) return; // in public mode, if the bot number is not the owner, ignore its own messages

  // reply-with-number after .menu
  if (/^\d{1,2}$/.test(text) && (pendingMenu.get(sender) || 0) > Date.now()) {
    pendingMenu.delete(sender);
    await ctx.showCategory(parseInt(text, 10) - 1);
    return;
  }

  if (!text.startsWith(config.prefix)) return;

  // rate limit
  const now = Date.now();
  if (now - (lastCommandAt.get(sender) || 0) < 1500) return;
  lastCommandAt.set(sender, now);

  const body = text.slice(config.prefix.length).trim();
  const [rawCommand, ...args] = body.split(/\s+/);
  const commandName = (rawCommand || '').toLowerCase();
  const command = registry.get(commandName);
  if (!command) {
    if (isOwner) await reply(`❓ Unknown command: ${config.prefix}${commandName}\nType ${config.prefix}menu.`);
    return;
  }

  ctx.args = args;
  ctx.text = args.join(' ');
  ctx.command = commandName;

  if (command.ownerOnly && !isOwner) return reply('👑 Only the owner can use this command.');
  if (command.groupOnly && !isGroup) return reply('👥 This command is for groups only.');

  await command.run(ctx);
}

console.log(`🤖 Starting ${config.botName}...`);
startBot().catch((e) => {
  console.error('Bot failed to start:', e);
  process.exit(1);
});
