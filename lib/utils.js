// HTTP helpers use Node's global fetch (undici), which pools connections
// with keep-alive by default — repeated API calls reuse sockets instead
// of paying a fresh TCP/TLS handshake every time.
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h || d) parts.push(`${h}h`);
  parts.push(`${m}m`, `${sec}s`);
  return parts.join(' ');
}

export async function fetchJson(url, opts = {}, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'user-agent': 'NBA-JASPER-BOT/1.0', ...(opts.headers || {}) } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function fetchText(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'curl/8.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

/** Safe calculator: recursive-descent parser, no eval(). Supports + - * / % ^ ( ) and decimals. */
export function safeCalc(input) {
  const src = String(input).replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  if (!/^[\d\s+\-*/%^().]+$/.test(src)) throw new Error('Only numbers and + - * / % ^ ( ) are allowed.');
  let i = 0;
  const peek = () => src[i];
  const eat = (c) => { if (src[i] === c) { i++; return true; } return false; };
  const skip = () => { while (src[i] === ' ') i++; };

  function parseExpr() {
    let v = parseTerm();
    for (;;) { skip(); if (eat('+')) v += parseTerm(); else if (eat('-')) v -= parseTerm(); else return v; }
  }
  function parseTerm() {
    let v = parsePower();
    for (;;) {
      skip();
      if (eat('*')) v *= parsePower();
      else if (eat('/')) { const d = parsePower(); if (d === 0) throw new Error('Cannot divide by zero.'); v /= d; }
      else if (eat('%')) { const d = parsePower(); if (d === 0) throw new Error('Cannot divide by zero.'); v %= d; }
      else return v;
    }
  }
  function parsePower() {
    const base = parseUnary();
    skip();
    if (eat('^')) return Math.pow(base, parsePower());
    return base;
  }
  function parseUnary() {
    skip();
    if (eat('-')) return -parseUnary();
    if (eat('+')) return parseUnary();
    return parseAtom();
  }
  function parseAtom() {
    skip();
    if (eat('(')) { const v = parseExpr(); skip(); if (!eat(')')) throw new Error('Missing closing bracket ).'); return v; }
    const start = i;
    while (i < src.length && /[\d.]/.test(src[i])) i++;
    if (start === i) throw new Error('I do not understand that calculation.');
    const n = Number(src.slice(start, i));
    if (!Number.isFinite(n)) throw new Error('That number is not correct.');
    return n;
  }

  const result = parseExpr();
  skip();
  if (i < src.length) throw new Error('I do not understand that calculation.');
  if (!Number.isFinite(result)) throw new Error('The result is too large.');
  return Math.round(result * 1e10) / 1e10;
}

export const numberOf = (jid = '') => jid.split('@')[0].split(':')[0];

export async function fetchBuffer(url, opts = {}, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'user-agent': 'NBA-JASPER-BOT/2.0', ...(opts.headers || {}) } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

export function mentionedJids(ctx) {
  return ctx.msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
}

export function targetJids(ctx) {
  const mentioned = mentionedJids(ctx);
  if (mentioned.length) return mentioned;
  const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (quoted) return [quoted];
  const num = (ctx.args.find((a) => /\d{7,}/.test(a)) || '').replace(/\D/g, '');
  return num ? [`${num}@s.whatsapp.net`] : [];
}

export const formatNaira = (n) => `₦${Number(n).toLocaleString('en-NG')}`;
