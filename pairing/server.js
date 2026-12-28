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
const COMMANDS_COUNT = 392;
const PAIR_TTL_MS = 10 * 60 * 1000; // unpaired attempts expire

// --- GitHub OAuth config -------------------------------------------------
// Flow: Get pairing code -> sign in with GitHub -> enter WhatsApp number ->
// pairing code -> pair in WhatsApp -> bot stays online on this server.
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
// Owner local test mode only: pairing without GitHub login.
const ALLOW_GUEST_PAIRING = process.env.ALLOW_GUEST_PAIRING === '1';
const OAUTH_CONFIGURED = Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET && SESSION_SECRET);
const SESSION_COOKIE = 'nba_session';
const STATE_COOKIE = 'nba_oauth_state';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const sessionsRoot = path.join(__dirname, 'sessions');
fs.mkdirSync(sessionsRoot, { recursive: true });
const registryFile = path.join(__dirname, 'registry.json'); // gitignored

// number -> { sock, status, pairedAt, handler, settings, save, pairToken, pairExpiresAt, github }
const sessions = new Map();
const ipHits = new Map();
const numberHits = new Map();
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Registry: WhatsApp number -> { github, githubId, pairedAt, updatedAt }
let registry = {};
try { registry = JSON.parse(fs.readFileSync(registryFile, 'utf8')) || {}; } catch { registry = {}; }
function saveRegistry() {
  fs.promises.writeFile(registryFile, JSON.stringify(registry, null, 2)).catch(() => {});
}
function linkNumber(number, user) {
  if (!user?.login) return;
  const now = new Date().toISOString();
  registry[number] = {
    github: user.login,
    githubId: user.id || null,
    pairedAt: registry[number]?.pairedAt || now,
    updatedAt: now,
  };
  saveRegistry();
}

app.set('trust proxy', 1);
app.use(express.json({ limit: '10kb' }));
app.use('/assets', express.static(path.join(__dirname, '..', 'assets')));

// --- Signed cookie session (HMAC, no extra dependencies) -----------------
const b64url = (buf) => Buffer.from(buf).toString('base64url');
function signSession(user) {
  const payload = b64url(JSON.stringify({
    login: user.login, id: user.id, name: user.name || user.login,
    avatar: user.avatar || '', exp: Date.now() + SESSION_TTL_MS,
  }));
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function readSession(req) {
  if (!OAUTH_CONFIGURED) return null;
  const raw = parseCookies(req)[SESSION_COOKIE];
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!user.login || !user.exp || user.exp < Date.now()) return null;
    return user;
  } catch { return null; }
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookieFlags(req) {
  const secure = PUBLIC_URL.startsWith('https://') || req.secure || req.headers['x-forwarded-proto'] === 'https';
  return `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
function publicBase(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  return `${req.protocol}://${req.get('host')}`;
}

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
    pairedAt: registry[number]?.pairedAt || null,
    github: registry[number]?.github || existing?.github || null,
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
        delete registry[number]; saveRegistry();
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

function stopSession(number, { removeRegistry = true } = {}) {
  const entry = sessions.get(number);
  if (entry?.sock) {
    try { entry.sock.logout(); } catch { /* ignore */ }
    try { entry.sock.end(undefined); } catch { /* ignore */ }
  }
  sessions.delete(number);
  if (removeRegistry && registry[number]) { delete registry[number]; saveRegistry(); }
  try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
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
  commands: COMMANDS_COUNT,
  githubAuth: OAUTH_CONFIGURED,
}));

// --- GitHub OAuth routes ---------------------------------------------------
app.get('/auth/github', (req, res) => {
  if (!OAUTH_CONFIGURED) return res.redirect('/?auth=not_configured#pair');
  const state = crypto.randomBytes(24).toString('base64url');
  res.setHeader('Set-Cookie', `${STATE_COOKIE}=${state}; ${cookieFlags(req)}; Max-Age=600`);
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', GITHUB_CLIENT_ID);
  url.searchParams.set('redirect_uri', `${publicBase(req)}/auth/github/callback`);
  url.searchParams.set('scope', 'read:user');
  url.searchParams.set('state', state);
  return res.redirect(url.toString());
});

app.get('/auth/github/callback', async (req, res) => {
  if (!OAUTH_CONFIGURED) return res.redirect('/?auth=not_configured#pair');
  const { code, state } = req.query;
  const expectedState = parseCookies(req)[STATE_COOKIE];
  res.setHeader('Set-Cookie', `${STATE_COOKIE}=; ${cookieFlags(req)}; Max-Age=0`);
  if (!code || !state || !expectedState || state !== expectedState) {
    return res.redirect('/?auth=failed#pair');
  }
  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code: String(code),
        redirect_uri: `${publicBase(req)}/auth/github/callback`,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) return res.redirect('/?auth=failed#pair');
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        authorization: `Bearer ${tokenData.access_token}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'NBA-JASPER-BOT-pairing',
      },
    });
    const gh = await userRes.json();
    if (!gh.login) return res.redirect('/?auth=failed#pair');
    const cookie = signSession({ login: gh.login, id: gh.id, name: gh.name, avatar: gh.avatar_url });
    res.setHeader('Set-Cookie', [
      `${STATE_COOKIE}=; ${cookieFlags(req)}; Max-Age=0`,
      `${SESSION_COOKIE}=${cookie}; ${cookieFlags(req)}; Max-Age=${SESSION_TTL_MS / 1000}`,
    ]);
    return res.redirect('/#pair');
  } catch {
    return res.redirect('/?auth=failed#pair');
  }
});

app.get('/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieFlags(req)}; Max-Age=0`);
  return res.redirect('/');
});

app.get('/api/me', (req, res) => {
  const user = readSession(req);
  res.json({
    configured: OAUTH_CONFIGURED,
    guestMode: ALLOW_GUEST_PAIRING,
    user: user ? { login: user.login, name: user.name, avatar: user.avatar } : null,
  });
});

app.get('/api/stats', (req, res) => {
  // Public stats only — phone numbers are never exposed here.
  res.json({
    online: [...sessions.values()].filter((s) => s.status === 'online').length,
    totalSessions: sessions.size,
    capacity: MAX_SESSIONS,
    commands: COMMANDS_COUNT,
  });
});

function ownSessions(user) {
  return Object.entries(registry)
    .filter(([, v]) => v.github === user.login)
    .map(([number, v]) => ({
      number,
      github: v.github,
      status: sessions.get(number)?.status || 'offline',
      pairedAt: sessions.get(number)?.pairedAt || v.pairedAt || null,
    }));
}

app.get('/api/dashboard', (req, res) => {
  const user = readSession(req);
  if (!user) {
    if (ALLOW_GUEST_PAIRING && !OAUTH_CONFIGURED) {
      return res.json({ guest: true, user: null, sessions: [] });
    }
    return res.status(401).json({ error: 'Sign in with GitHub first.', code: 'auth_required' });
  }
  return res.json({ user: { login: user.login, name: user.name, avatar: user.avatar }, sessions: ownSessions(user) });
});

app.post('/api/disconnect', (req, res) => {
  const user = readSession(req);
  if (!user) return res.status(401).json({ error: 'Sign in with GitHub first.', code: 'auth_required' });
  const number = String(req.body?.number || '').replace(/\D/g, '');
  if (registry[number]?.github !== user.login) {
    return res.status(403).json({ error: 'That session does not belong to your GitHub account.' });
  }
  stopSession(number);
  return res.json({ ok: true, sessions: ownSessions(user) });
});

app.post('/pair', async (req, res) => {
  const user = readSession(req);
  if (OAUTH_CONFIGURED && !user) {
    return res.status(401).json({ error: 'Sign in with GitHub first, then enter your number.', code: 'auth_required' });
  }
  if (!OAUTH_CONFIGURED && !ALLOW_GUEST_PAIRING) {
    return res.status(503).json({
      error: 'GitHub sign-in is not set up on this server yet. The owner must add GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and SESSION_SECRET (see README).',
      code: 'auth_not_configured',
    });
  }
  const ip = req.ip || 'unknown';
  if (rateLimited(ipHits, ip, 5, PAIR_TTL_MS)) {
    return res.status(429).json({ error: 'Too many attempts. Please wait 10 minutes and try again.' });
  }
  const number = String(req.body?.number || '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(number)) {
    return res.status(400).json({ error: 'Enter your WhatsApp number with country code, digits only. Example: 2349010809436' });
  }
  // A number already linked to another GitHub account cannot be taken over.
  if (user && registry[number]?.github && registry[number].github !== user.login) {
    return res.status(403).json({ error: 'This number is already paired under a different GitHub account. Unlink it in WhatsApp or sign in with that account.' });
  }
  if (rateLimited(numberHits, hash(number), 3, PAIR_TTL_MS)) {
    return res.status(429).json({ error: 'Too many codes for this number. Please wait 10 minutes and try again.' });
  }

  const existing = sessions.get(number);
  if (existing?.status === 'online') {
    if (user) { linkNumber(number, user); existing.github = user.login; }
    return res.json({ status: 'online', message: 'Your bot is already online. Send .menu in your WhatsApp.' });
  }
  if (!existing && sessions.size >= MAX_SESSIONS) {
    return res.status(503).json({ error: 'The bot server is full right now. Please try again later.' });
  }

  try {
    const entry = await startSession(number, { requestCode: true });
    entry.pairToken = crypto.randomUUID();
    entry.pairExpiresAt = Date.now() + PAIR_TTL_MS;
    if (user) { linkNumber(number, user); entry.github = user.login; }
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
      number, status: s.status, pairedAt: s.pairedAt, github: s.github || registry[number]?.github || null,
    })),
  });
});

app.delete('/admin/sessions/:number', requireAdmin, (req, res) => {
  const number = String(req.params.number).replace(/\D/g, '');
  stopSession(number);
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
  app.listen(PORT, () => console.log(
    `Pairing server running on port ${PORT} (max ${MAX_SESSIONS} sessions, GitHub auth ${OAUTH_CONFIGURED ? 'on' : 'NOT configured'}${ALLOW_GUEST_PAIRING ? ', guest pairing ON' : ''})`));
});
