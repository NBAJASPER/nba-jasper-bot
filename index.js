import 'dotenv/config';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { loadSettings, saveSettings } from './lib/settings.js';
import { createHandler } from './lib/handler.js';
import { botName, prefix } from './commands/index.js';

const startedAt = Date.now();
const settings = loadSettings();
const logger = pino({ level: 'silent' });
const mode = () => settings.mode || config.mode;

function restoreSessionFromEnv() {
  const sessionId = process.env.SESSION_ID;
  if (!sessionId) return;
  const credsPath = path.join(process.cwd(), 'session', 'creds.json');
  if (fs.existsSync(credsPath)) return;
  try {
    const raw = Buffer.from(sessionId.trim(), 'base64').toString('utf8');
    JSON.parse(raw); // validate
    fs.mkdirSync(path.dirname(credsPath), { recursive: true });
    fs.writeFileSync(credsPath, raw);
    console.log('🔐 Session restored from SESSION_ID.');
  } catch {
    console.error('⚠️ SESSION_ID is not valid base64 creds JSON. Ignoring it; pair again to get a fresh one.');
  }
}

async function startBot() {
  restoreSessionFromEnv();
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
      console.log(`✅ ${botName()} connected. Mode: ${mode()} · Prefix: ${prefix()}`);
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

  const handler = createHandler({
    ownerNumber: config.ownerNumber,
    settings,
    save: saveSettings,
    startedAt,
  });
  handler.attach(sock);

  return sock;
}

console.log(`🤖 Starting ${botName()} v2.1.0...`);
startBot().catch((e) => {
  console.error('Bot failed to start:', e);
  process.exit(1);
});
