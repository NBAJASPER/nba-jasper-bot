import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, Browsers } from '@whiskeysockets/baileys';
import pino from 'pino';
import { createHandler } from '../lib/handler.js';
import { defaultSettings, normalizePresenceSettings } from '../lib/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS || '20', 10);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const PAIR_TTL_MS = 10 * 60 * 1000; // unpaired attempts expire

const sessionsRoot = path.join(__dirname, 'sessions');
fs.mkdirSync(sessionsRoot, { recursive: true });

// number -> { sock, status, pairedAt, handler, settings, save, pairToken, pairExpiresAt }
const sessions = new Map();
const ipHits = new Map();
const numberHits = new Map();
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');

app.use(express.json({ limit: '10kb' }));
app.use('/assets', express.static(path.join(__dirname, '..', 'assets')));

function rateLimited(map, key, limit, windowMs) {
  const now = Date.now();
  const hits = (map.get(key) || []).filter((ts) => now - ts < windowMs);
  hits.push(now);
  map.set(key, hits);
  return hits.length > limit;
}

function sessionDir(number) {
  return path.join(sessionsRoot, number);
}

function loadInstanceSettings(number) {
  const file = path.join(sessionDir(number), 'settings.json');
  let settings = defaultSettings();
  try {
    settings = { ...settings, ...normalizePresenceSettings(JSON.parse(fs.readFileSync(file, 'utf8'))) };
  } catch { /* fresh instance */ }
  // Each paired user owns their instance; private mode by default.
  if (!settings.mode) settings.mode = 'private';
  // Debounced async save: settings are in memory, disk writes coalesce
  // within 1 second and never block a command reply.
  let saveTimer = null;
  const save = () => {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
      saveTimer = null;
      try {
        await fs.promises.mkdir(sessionDir(number), { recursive: true });
        await fs.promises.writeFile(file, JSON.stringify(settings, null, 2));
      } catch { /* ignore */ }
    }, 1000);
    saveTimer.unref?.();
  };
  return { settings, save };
}

function registeredNumbers() {
  try {
    return fs.readdirSync(sessionsRoot).filter((name) =>
      /^\d{10,15}$/.test(name) && fs.existsSync(path.join(sessionsRoot, name, 'auth', 'creds.json')));
  } catch {
    return [];
  }
}

async function startSession(number, { requestCode = false } = {}) {
  const existing = sessions.get(number);
  if (existing && existing.status === 'online') return existing;
  if (existing?.sock) {
    try { existing.sock.end(undefined); } catch { /* ignore */ }
  }

  const authDir = path.join(sessionDir(number), 'auth');
  fs.mkdirSync(authDir, { recursive: true });
  const { settings, save } = loadInstanceSettings(number);
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
  });

  const entry = {
    sock, settings, save,
    status: 'connecting',
    pairedAt: null,
    pairToken: existing?.pairToken || null,
    pairExpiresAt: existing?.pairExpiresAt || 0,
    handler: createHandler({ ownerNumber: number, settings, save }),
  };
  sessions.set(number, entry);
  entry.handler.attach(sock);
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'open') {
      entry.status = 'online';
      entry.pairedAt = entry.pairedAt || new Date().toISOString();
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        // User unlinked the device: clean up so they can pair fresh.
        sessions.delete(number);
        try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
        return;
      }
      entry.status = 'reconnecting';
      setTimeout(() => {
        if (sessions.get(number) === entry) startSession(number).catch(() => {});
      }, 5000).unref();
    }
  });

  if (requestCode && !sock.authState.creds.registered) {
    await new Promise((r) => setTimeout(r, 2500));
    entry.code = await sock.requestPairingCode(number);
    entry.status = 'code_ready';
  }
  return entry;
}

// Resume every previously paired session on server restart.
async function resumeAll() {
  for (const number of registeredNumbers().slice(0, MAX_SESSIONS)) {
    try { await startSession(number); } catch { /* skip broken session */ }
  }
}

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/health', (req, res) => res.json({
  ok: true,
  online: [...sessions.values()].filter((s) => s.status === 'online').length,
  capacity: MAX_SESSIONS,
}));

app.post('/pair', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (rateLimited(ipHits, ip, 5, PAIR_TTL_MS)) {
    return res.status(429).json({ error: 'Too many attempts. Please wait 10 minutes and try again.' });
  }
  const number = String(req.body?.number || '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(number)) {
    return res.status(400).json({ error: 'Enter your WhatsApp number with country code, digits only. Example: 2349010809436' });
  }
  if (rateLimited(numberHits, hash(number), 3, PAIR_TTL_MS)) {
    return res.status(429).json({ error: 'Too many codes for this number. Please wait 10 minutes and try again.' });
  }

  const existing = sessions.get(number);
  if (existing?.status === 'online') {
    return res.json({ status: 'online', message: 'Your bot is already online. Send .menu in your WhatsApp.' });
  }
  if (!existing && sessions.size >= MAX_SESSIONS) {
    return res.status(503).json({ error: 'The bot server is full right now. Please try again later.' });
  }

  try {
    const entry = await startSession(number, { requestCode: true });
    entry.pairToken = crypto.randomUUID();
    entry.pairExpiresAt = Date.now() + PAIR_TTL_MS;
    if (!entry.code) {
      return res.json({ status: entry.status, message: 'Your bot is connecting. Send .menu in your WhatsApp in a few seconds.' });
    }
    return res.json({ status: 'code_ready', code: entry.code, token: entry.pairToken, expiresInSeconds: PAIR_TTL_MS / 1000 });
  } catch {
    return res.status(502).json({ error: 'Could not get a pairing code right now. Check the number and try again.' });
  }
});

app.get('/status', (req, res) => {
  const token = String(req.query.token || '');
  for (const entry of sessions.values()) {
    if (entry.pairToken && entry.pairToken === token) {
      return res.json({ status: entry.status });
    }
  }
  return res.status(404).json({ status: 'expired' });
});

// Admin only: list/remove sessions. Numbers are never public.
function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN || req.headers['x-admin-token'] !== ADMIN_TOKEN) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  return next();
}

app.get('/admin/sessions', requireAdmin, (req, res) => {
  res.json({
    sessions: [...sessions.entries()].map(([number, s]) => ({
      number, status: s.status, pairedAt: s.pairedAt,
    })),
  });
});

app.delete('/admin/sessions/:number', requireAdmin, (req, res) => {
  const number = String(req.params.number).replace(/\D/g, '');
  const entry = sessions.get(number);
  if (entry?.sock) {
    try { entry.sock.logout(); } catch { /* ignore */ }
    try { entry.sock.end(undefined); } catch { /* ignore */ }
  }
  sessions.delete(number);
  try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
  res.json({ ok: true });
});

// Expire unpaired attempts so they do not hold a slot forever.
setInterval(() => {
  const now = Date.now();
  for (const [number, entry] of sessions) {
    if (entry.status !== 'online' && entry.pairExpiresAt && entry.pairExpiresAt < now
        && !fs.existsSync(path.join(sessionDir(number), 'auth', 'creds.json'))) {
      try { entry.sock?.end(undefined); } catch { /* ignore */ }
      sessions.delete(number);
      try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
}, 30000).unref();

resumeAll().finally(() => {
  app.listen(PORT, () => console.log(`Pairing server running on port ${PORT} (max ${MAX_SESSIONS} sessions)`));
});
