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
import {
  createReconnect, disconnectCode, isFatalDisconnect, fatalReason,
  installProcessGuards, capMap,
} from '../lib/reconnect.js';
import { LOGGED_OUT, isLoggedOutDisconnect, clearAuthDir, notifyLogoutWebhook } from '../lib/logout.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS || '20', 10);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const COMMANDS_COUNT = 395;
const PAIR_TTL_MS = 10 * 60 * 1000; // unpaired attempts expire
const startedAt = Date.now();
let shuttingDown = false;

// --- GitHub OAuth config -------------------------------------------------
// Flow: Get pairing code -> sign in with GitHub -> enter WhatsApp number ->
// pairing code -> pair in WhatsApp -> bot stays online on this server.
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
// Owner local test mode only: pairing without GitHub login.
const ALLOW_GUEST_PAIRING = process.env.ALLOW_GUEST_PAIRING === '1';
// Optional: POST a JSON alert here when a paired bot is logged out (401).
const LOGOUT_WEBHOOK_URL = process.env.LOGOUT_WEBHOOK_URL || '';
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
let registrySaveTimer = null;
function saveRegistry() {
  if (registrySaveTimer) return; // coalesce bursts into one atomic write
  registrySaveTimer = setTimeout(() => {
    registrySaveTimer = null;
    const tmp = `${registryFile}.tmp`;
    fs.promises.writeFile(tmp, JSON.stringify(registry, null, 2))
      .then(() => fs.promises.rename(tmp, registryFile))
      .catch(() => {});
  }, 500);
  registrySaveTimer.unref?.();
}
function saveRegistrySync() {
  if (registrySaveTimer) { clearTimeout(registrySaveTimer); registrySaveTimer = null; }
  try {
    const tmp = `${registryFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(registry, null, 2));
    fs.renameSync(tmp, registryFile);
  } catch { /* shutdown must not hang */ }
}
function linkNumber(number, user) {
  if (!user?.login) return;
  const now = new Date().toISOString();
  registry[number] = {
    ...registry[number], // keep status/loggedOutAt across re-links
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
  capMap(map, 5000); // memory cap against IP/number spray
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
        const tmp = `${file}.tmp`;
        await fs.promises.writeFile(tmp, JSON.stringify(settings, null, 2));
        await fs.promises.rename(tmp, file);
      } catch { /* ignore */ }
    }, 1000);
    saveTimer.unref?.();
  };
  const flushSync = () => {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      fs.mkdirSync(sessionDir(number), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
      fs.renameSync(tmp, file);
    } catch { /* ignore */ }
  };
  return { settings, save, flushSync };
}

function registeredNumbers() {
  try {
    return fs.readdirSync(sessionsRoot).filter((name) =>
      /^\d{10,15}$/.test(name) && fs.existsSync(path.join(sessionsRoot, name, 'auth', 'creds.json')));
  } catch {
    return [];
  }
}

function closeEntrySocket(entry) {
  try { entry.detachHandler?.(); } catch { /* ignore */ }
  entry.detachHandler = null;
  if (entry.sock) {
    try { entry.sock.ev.removeAllListeners?.(); } catch { /* ignore */ }
    try { entry.sock.end(undefined); } catch { /* ignore */ }
    try { entry.sock.ws?.close?.(); } catch { /* ignore */ }
    entry.sock = null;
  }
}

async function startSession(number, { requestCode = false } = {}) {
  let entry = sessions.get(number);
  if (entry?.status === 'online' && entry.sock) return entry;
  if (entry?.starting) return entry.starting; // no duplicate sockets/storms

  if (!entry) {
    const { settings, save, flushSync } = loadInstanceSettings(number);
    entry = {
      sock: null, settings, save, flushSync,
      status: 'connecting',
      pairedAt: registry[number]?.pairedAt || null,
      github: registry[number]?.github || null,
      pairToken: null,
      pairExpiresAt: 0,
      code: null,
      loggedOutAt: registry[number]?.loggedOutAt || null,
      detachHandler: null,
      starting: null,
      lastEventAt: Date.now(),
      lastOpenAt: 0,
      // One handler per paired user for the life of the entry; sockets
      // attach/detach on reconnect so listeners never double.
      handler: createHandler({ ownerNumber: number, settings, save }),
      reconnect: null,
    };
    entry.reconnect = createReconnect({
      label: `bot ${number.slice(-4)}`,
      connect: () => startSession(number),
    });
    sessions.set(number, entry);
  }

  entry.starting = (async () => {
    entry.reconnect.resume(); // a re-paired logged-out session may reconnect again
    closeEntrySocket(entry); // never two live sockets for one number
    const authDir = path.join(sessionDir(number), 'auth');
    fs.mkdirSync(authDir, { recursive: true });
    // Credentials persist on disk, so reconnect/restart resumes the same
    // paired device with no new pairing code and no Session ID.
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const sock = makeWASocket({
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      keepAliveIntervalMs: 30000, // protocol keep-alive ping
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      retryRequestDelayMs: 1000,
      maxMsgRetryCount: 5,
      syncFullHistory: false, // saves RAM/disk per session
      generateHighQualityLinkPreview: false,
    });
    entry.sock = sock;
    entry.status = entry.status === 'online' ? 'reconnecting' : 'connecting';
    entry.code = null;
    entry.lastEventAt = Date.now();
    entry.detachHandler = entry.handler.attach(sock);
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('messages.upsert', () => { entry.lastEventAt = Date.now(); });

    sock.ev.on('connection.update', (update) => {
      if (entry.sock !== sock) return; // stale socket
      entry.lastEventAt = Date.now();
      const { connection, lastDisconnect } = update;
      if (connection === 'open') {
        entry.status = 'online';
        entry.code = null;
        entry.loggedOutAt = null;
        entry.lastOpenAt = Date.now();
        entry.pairedAt = entry.pairedAt || new Date().toISOString();
        if (registry[number]) {
          registry[number].status = 'online';
          registry[number].loggedOutAt = null;
          registry[number].updatedAt = new Date().toISOString();
          saveRegistry();
        }
        entry.reconnect.reset(); // healthy: backoff back to base delay
      }
      if (connection === 'close') {
        const code = disconnectCode(lastDisconnect);
        closeEntrySocket(entry);
        if (shuttingDown) return;
        if (isLoggedOutDisconnect(code)) {
          // 401 loggedOut: WhatsApp unlinked the device, so the auth
          // creds are dead and reconnecting can never revive them. Keep
          // EVERYTHING else — GitHub registry link, settings.json
          // (premium, member rank, group settings) — clear only the dead
          // auth folder, mark logged_out, and let the owner one-click
          // re-pair from the dashboard for a fresh code (same number).
          entry.status = LOGGED_OUT;
          entry.code = null;
          entry.pairToken = null;
          entry.pairExpiresAt = 0;
          entry.loggedOutAt = new Date().toISOString();
          entry.reconnect.stop();
          entry.flushSync?.(); // settings/premium/rank safely on disk
          clearAuthDir(path.join(sessionDir(number), 'auth'));
          if (registry[number]) {
            registry[number].status = LOGGED_OUT;
            registry[number].loggedOutAt = entry.loggedOutAt;
            registry[number].updatedAt = entry.loggedOutAt;
            saveRegistry();
          }
          console.log(`🚪 Session ${number.slice(-4)} logged out. Data kept — owner can tap Re-pair on the dashboard.`);
          notifyLogoutWebhook({
            url: LOGOUT_WEBHOOK_URL,
            number,
            github: entry.github || registry[number]?.github || null,
            loggedOutAt: entry.loggedOutAt,
            repairUrl: PUBLIC_URL ? `${PUBLIC_URL}/#dashboard` : '',
          }).catch(() => { /* webhook must never break the server */ });
          return;
        }
        if (isFatalDisconnect(code)) {
          // Banned / replaced: reconnecting cannot help.
          // Clean up so the user can pair fresh.
          console.log(`🚪 Session ${number.slice(-4)} ended: ${fatalReason(code)}.`);
          entry.reconnect.stop();
          sessions.delete(number);
          delete registry[number]; saveRegistry();
          try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
          return;
        }
        entry.status = 'reconnecting';
        entry.reconnect.schedule(); // backoff + jitter, capped at 60s
      }
    });

    if (requestCode && !sock.authState.creds.registered) {
      await new Promise((r) => setTimeout(r, 2500));
      entry.code = await sock.requestPairingCode(number);
      entry.status = 'code_ready';
    }
    return entry;
  })();

  try {
    return await entry.starting;
  } catch (e) {
    entry.status = 'reconnecting';
    if (!shuttingDown) entry.reconnect.schedule();
    throw e;
  } finally {
    entry.starting = null;
  }
}

function stopSession(number, { removeRegistry = true } = {}) {
  const entry = sessions.get(number);
  if (entry) {
    entry.reconnect?.stop();
    try { entry.sock?.logout(); } catch { /* ignore */ }
    closeEntrySocket(entry);
    entry.flushSync?.();
  }
  sessions.delete(number);
  if (removeRegistry && registry[number]) { delete registry[number]; saveRegistry(); }
  try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
}

// Resume every previously paired session on server restart, staggered so
// a restart with many users does not reconnect-storm WhatsApp.
async function resumeAll() {
  const numbers = registeredNumbers().slice(0, MAX_SESSIONS);
  console.log(`♻️ Resuming ${numbers.length} paired session(s)...`);
  for (const [i, number] of numbers.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1000));
    startSession(number).catch(() => { /* its reconnect scheduler retries */ });
  }
}

// Watchdog: revive sessions whose socket died silently (no close event),
// and sessions stuck reconnecting with no timer pending.
const watchdog = setInterval(() => {
  if (shuttingDown) return;
  const now = Date.now();
  for (const [number, entry] of sessions) {
    if (entry.status === LOGGED_OUT) continue; // waits for owner to re-pair
    if (entry.starting || entry.reconnect?.pending) continue;
    const wsState = entry.sock?.ws?.readyState; // 1 = OPEN
    const stale = now - (entry.lastEventAt || 0) > 10 * 60 * 1000;
    if (entry.sock && wsState !== undefined && wsState !== 1 && stale) {
      console.log(`🐕 Watchdog: session ${number.slice(-4)} stale, reconnecting...`);
      entry.status = 'reconnecting';
      closeEntrySocket(entry);
      entry.reconnect.schedule();
    } else if (!entry.sock && entry.status !== 'code_ready' && entry.lastOpenAt) {
      entry.reconnect.schedule();
    }
  }
}, 60000);
watchdog.unref?.();

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/health', (req, res) => {
  const byStatus = {};
  for (const entry of sessions.values()) byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
  // Logged-out users survive a server restart in the registry even before
  // their session entry is recreated — count them too.
  let registryLoggedOut = 0;
  for (const [number, v] of Object.entries(registry)) {
    if (v.status === LOGGED_OUT && !sessions.has(number)) registryLoggedOut += 1;
  }
  res.json({
    ok: true,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    sessions: sessions.size,
    online: byStatus.online || 0,
    reconnecting: byStatus.reconnecting || 0,
    loggedOut: (byStatus[LOGGED_OUT] || 0) + registryLoggedOut,
    connecting: (byStatus.connecting || 0) + (byStatus.code_ready || 0),
    capacity: MAX_SESSIONS,
    commands: COMMANDS_COUNT,
    githubAuth: OAUTH_CONFIGURED,
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
  });
});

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
    .map(([number, v]) => {
      const entry = sessions.get(number);
      // After a server restart a logged-out user has no live entry yet,
      // but the registry still knows — dashboard must still offer Re-pair.
      const status = entry?.status || (v.status === LOGGED_OUT ? LOGGED_OUT : 'offline');
      return {
        number,
        github: v.github,
        status,
        loggedOutAt: entry?.loggedOutAt || v.loggedOutAt || null,
        canRepair: status === LOGGED_OUT,
        pairedAt: entry?.pairedAt || v.pairedAt || null,
      };
    });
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

// One-click re-pair after a logout: the number and GitHub account are
// already known from the registry, so the owner only taps Re-pair and
// enters the fresh code in WhatsApp. Settings/premium/rank are kept.
app.post('/api/repair', async (req, res) => {
  const user = readSession(req);
  if (!user) return res.status(401).json({ error: 'Sign in with GitHub first.', code: 'auth_required' });
  const number = String(req.body?.number || '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(number)) {
    return res.status(400).json({ error: 'Invalid number.' });
  }
  if (registry[number]?.github !== user.login) {
    return res.status(403).json({ error: 'That session does not belong to your GitHub account.' });
  }
  const ip = req.ip || 'unknown';
  if (rateLimited(ipHits, ip, 5, PAIR_TTL_MS) || rateLimited(numberHits, hash(number), 3, PAIR_TTL_MS)) {
    return res.status(429).json({ error: 'Too many attempts. Please wait 10 minutes and try again.' });
  }
  const existing = sessions.get(number);
  if (existing?.status === 'online') {
    return res.json({ status: 'online', message: 'Your bot is already online. Send .menu in your WhatsApp.' });
  }
  const knownStatus = existing?.status || registry[number]?.status || 'offline';
  if (knownStatus !== LOGGED_OUT && knownStatus !== 'offline' && knownStatus !== 'code_ready') {
    return res.status(409).json({
      error: `Your bot is ${knownStatus} right now. Wait a few seconds and check the dashboard again.`,
      status: knownStatus,
    });
  }
  try {
    // Clear only the dead auth creds (settings/premium/rank stay), then
    // start fresh so WhatsApp issues a new pairing code for this number.
    clearAuthDir(path.join(sessionDir(number), 'auth'));
    if (existing) { existing.code = null; existing.status = 'connecting'; }
    const entry = await startSession(number, { requestCode: true });
    entry.github = user.login;
    entry.pairToken = crypto.randomUUID();
    entry.pairExpiresAt = Date.now() + PAIR_TTL_MS;
    if (!entry.code) {
      return res.json({ status: entry.status, message: 'Your bot is connecting. Send .menu in your WhatsApp in a few seconds.' });
    }
    return res.json({
      status: 'code_ready', code: entry.code, token: entry.pairToken,
      number, expiresInSeconds: PAIR_TTL_MS / 1000,
      message: 'Enter this fresh code in WhatsApp → Linked devices → Link with phone number. Your settings, premium and rank are kept.',
    });
  } catch {
    const entry = sessions.get(number);
    if (entry && entry.status !== 'online') {
      entry.reconnect?.stop(); // do not auto-reconnect an unregistered socket
      closeEntrySocket(entry);
      entry.status = LOGGED_OUT; // still needs re-pair
    }
    return res.status(502).json({ error: 'Could not get a fresh pairing code right now. Tap Re-pair again in a minute.' });
  }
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
    if (existing?.status === LOGGED_OUT || registry[number]?.status === LOGGED_OUT) {
      clearAuthDir(path.join(sessionDir(number), 'auth')); // dead creds only, data kept
      if (existing) existing.status = 'connecting';
    }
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
  const list = [...sessions.entries()].map(([number, s]) => ({
    number, status: s.status, pairedAt: s.pairedAt,
    loggedOutAt: s.loggedOutAt || registry[number]?.loggedOutAt || null,
    github: s.github || registry[number]?.github || null,
  }));
  for (const [number, v] of Object.entries(registry)) {
    if (!sessions.has(number) && v.status === LOGGED_OUT) {
      list.push({ number, status: LOGGED_OUT, pairedAt: v.pairedAt || null, loggedOutAt: v.loggedOutAt || null, github: v.github || null });
    }
  }
  res.json({ sessions: list });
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
    if (entry.status === 'code_ready' && entry.pairExpiresAt && entry.pairExpiresAt < now
        && registry[number]?.loggedOutAt) {
      // Re-pair code expired unused: back to logged_out, data still kept.
      entry.reconnect?.stop();
      closeEntrySocket(entry);
      entry.code = null;
      entry.pairToken = null;
      entry.status = LOGGED_OUT;
      continue;
    }
    if (entry.status !== 'online' && entry.status !== LOGGED_OUT && !registry[number]
        && entry.pairExpiresAt && entry.pairExpiresAt < now
        && !fs.existsSync(path.join(sessionDir(number), 'auth', 'creds.json'))) {
      entry.reconnect?.stop();
      closeEntrySocket(entry);
      sessions.delete(number);
      try { fs.rmSync(sessionDir(number), { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
}, 30000).unref();

let httpServer = null;
resumeAll().finally(() => {
  httpServer = app.listen(PORT, () => console.log(
    `Pairing server running on port ${PORT} (max ${MAX_SESSIONS} sessions, GitHub auth ${OAUTH_CONFIGURED ? 'on' : 'NOT configured'}${ALLOW_GUEST_PAIRING ? ', guest pairing ON' : ''})`));
});

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`🛑 ${signal}: saving registry/settings and shutting down...`);
  clearInterval(watchdog);
  saveRegistrySync();
  for (const entry of sessions.values()) {
    entry.reconnect?.stop();
    entry.flushSync?.(); // per-instance settings to disk
    closeEntrySocket(entry); // sessions stay on disk and resume on restart
  }
  if (httpServer) httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref?.();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// One bad session/command must not kill every paired bot. Uncaught
// exceptions leave unknown state: save everything and exit non-zero so
// pm2/systemd restarts a clean process that resumes all sessions.
installProcessGuards({
  label: 'pairing server',
  onFatal: () => {
    saveRegistrySync();
    for (const entry of sessions.values()) entry.flushSync?.();
    setTimeout(() => process.exit(1), 500).unref?.();
  },
});
