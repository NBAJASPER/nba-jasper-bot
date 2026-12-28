import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { config } from '../config.js';
import { fetchJson, fetchBuffer, pick } from '../lib/utils.js';
import { getSharp, sharpError } from '../lib/media.js';

const execFileAsync = promisify(execFile);
const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });
const num = (ctx, i = 0) => parseFloat(String(ctx.args[i] || '').replace(/,/g, ''));
const needNum = (ctx, usage) => (Number.isFinite(num(ctx)) ? null : ctx.reply(usage));

async function quotedBuffer(ctx, kinds = ['imageMessage', 'stickerMessage']) {
  const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const direct = ctx.msg.message;
  let mediaMsg = null;
  let source = null;
  for (const k of kinds) {
    if (quoted?.[k]) { mediaMsg = quoted[k]; source = quoted; break; }
    if (direct?.[k]) { mediaMsg = direct[k]; source = direct; break; }
  }
  if (!mediaMsg) return null;
  try {
    const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
    return await downloadMediaMessage({ key: ctx.msg.key, message: source }, 'buffer', {});
  } catch {
    return null;
  }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function styledLogo(text, stops, accent) {
  const sharp = await getSharp();
  if (!sharp) return null;
  const name = esc(text).slice(0, 28);
  const fontSize = name.length > 18 ? 72 : name.length > 10 ? 96 : 128;
  const svg = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${stops[0]}"/><stop offset="0.55" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <circle cx="640" cy="290" r="145" fill="none" stroke="${accent}" stroke-width="10" opacity="0.95"/>
    <text x="50%" y="300" font-family="DejaVu Sans, Arial, sans-serif" font-size="150" font-weight="bold"
      fill="${accent}" text-anchor="middle" dominant-baseline="middle">${esc(name.charAt(0).toUpperCase() || 'N')}</text>
    <text x="50%" y="535" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="bold"
      fill="#ffffff" text-anchor="middle">${name}</text>
    <text x="50%" y="615" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" fill="${accent}" text-anchor="middle">NBA JASPER BOT</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

const logoStyles = {
  logoneon: [['#050510', '#1b0533', '#001a2e'], '#22d3ee'],
  logofire: [['#1a0500', '#4a0e00', '#200a00'], '#fb923c'],
  logoice: [['#02131f', '#07304a', '#0a4a5e'], '#a5f3fc'],
  logogold: [['#171100', '#3d2c00', '#1f1800'], '#facc15'],
  logopurple: [['#12002e', '#2e1065', '#170038'], '#c084fc'],
};

async function imageEffect(ctx, label, transform) {
  if (!(await getSharp())) return ctx.reply(sharpError);
  const buffer = await quotedBuffer(ctx);
  if (!buffer) return ctx.reply(`🖼️ Reply to an image with .${ctx.command}`);
  try {
    const sharp = await getSharp();
    const image = await transform(sharp(buffer).rotate()).png().toBuffer();
    return ctx.send({ image, caption: `✨ ${label} — by ${config.botName}` });
  } catch {
    return ctx.reply('⚠️ I could not process that image. Try a JPG or PNG.');
  }
}

async function poster(ctx, title, color) {
  if (!(await getSharp())) return ctx.reply(sharpError);
  const buffer = await quotedBuffer(ctx);
  if (!buffer) return ctx.reply(`🖼️ Reply to an image with .${ctx.command}`);
  try {
    const sharp = await getSharp();
    const base = await sharp(buffer).rotate().resize(900, 900, { fit: 'cover' }).png().toBuffer();
    const overlay = Buffer.from(`<svg width="900" height="900" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="740" width="900" height="160" fill="rgba(0,0,0,0.72)"/>
      <text x="50%" y="845" font-family="DejaVu Sans, Arial, sans-serif" font-size="96" font-weight="bold"
        fill="${color}" text-anchor="middle" letter-spacing="8">${title}</text></svg>`);
    const image = await sharp(base).composite([{ input: overlay }]).png().toBuffer();
    return ctx.send({ image, caption: `${title} — by ${config.botName}` });
  } catch {
    return ctx.reply('⚠️ I could not process that image. Try a JPG or PNG.');
  }
}

// Unicode text styles
const mapLetters = (s, upperBase, lowerBase, digitBase = null) => s.replace(/[a-z0-9]/gi, (c) => {
  if (/[0-9]/.test(c)) return digitBase ? String.fromCodePoint(digitBase + Number(c)) : c;
  return String.fromCodePoint((c <= 'Z' ? upperBase : lowerBase) + (c.toLowerCase().charCodeAt(0) - 97));
});
const textStyles = {
  textbold: (s) => mapLetters(s, 0x1D400, 0x1D41A, 0x1D7CE),
  textitalic: (s) => mapLetters(s, 0x1D434, 0x1D44E),
  textmono: (s) => mapLetters(s, 0x1D670, 0x1D68A, 0x1D7F6),
  textbubble: (s) => s.replace(/[a-z0-9]/gi, (c) => (/[0-9]/.test(c)
    ? (c === '0' ? '⓪' : String.fromCodePoint(0x2460 + Number(c) - 1))
    : String.fromCodePoint((c <= 'Z' ? 0x24B6 : 0x24D0) + (c.toLowerCase().charCodeAt(0) - 97)))),
  textsquare: (s) => s.replace(/[a-z]/gi, (c) => String.fromCodePoint(0x1F130 + (c.toLowerCase().charCodeAt(0) - 97))),
};

const morseMap = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
const morseReverse = Object.fromEntries(Object.entries(morseMap).map(([k, v]) => [v, k]));

const fallbackRates = { USD: 1, NGN: 1550, EUR: 0.92, GBP: 0.79, GHS: 15.5, KES: 129, ZAR: 18.2, CAD: 1.36, AUD: 1.52, JPY: 155, CNY: 7.2, INR: 84 };

const audioEffects = {
  bass: 'bass=g=12',
  nightcore: 'asetrate=44100*1.25,aresample=44100,atempo=1.06',
  slowed: 'asetrate=44100*0.82,aresample=44100,atempo=0.95',
  reverb: 'aecho=0.8:0.88:60:0.4',
  echoaudio: 'aecho=0.8:0.9:1000:0.3',
  robotvoice: 'afftfilt=real=\'hypot(re,im)*sin(0)\':imag=\'hypot(re,im)*cos(0)\':win_size=512:overlap=0.75',
  chipmunk: 'asetrate=44100*1.6,aresample=44100',
  deepvoice: 'asetrate=44100*0.72,aresample=44100',
  fastaudio: 'atempo=1.6',
  reverseaudio: 'areverse',
};

async function audioEffect(ctx, name) {
  const buffer = await quotedBuffer(ctx, ['audioMessage']);
  if (!buffer) return ctx.reply(`🎧 Reply to a voice note or audio with .${name}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nba-audio-'));
  const input = path.join(dir, 'in.ogg');
  const output = path.join(dir, 'out.mp3');
  try {
    fs.writeFileSync(input, buffer);
    await execFileAsync('ffmpeg', ['-y', '-i', input, '-af', audioEffects[name], output], { timeout: 60000 });
    const audio = fs.readFileSync(output);
    return ctx.send({ audio, mimetype: 'audio/mpeg', ptt: true });
  } catch (e) {
    if (e.code === 'ENOENT') return ctx.reply('🎧 Audio effects need ffmpeg on the server. Owner: install ffmpeg and restart the bot.');
    return ctx.reply('🎧 I could not process that audio. Try a shorter voice note.');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export default [
  // ---------- TOOLS ----------
  cmd('currency', ['convertmoney', 'fx'], 'TOOLS', 'Currency converter', async (ctx) => {
    const amount = num(ctx);
    const from = (ctx.args[1] || 'USD').toUpperCase();
    const to = (ctx.args[2] || 'NGN').toUpperCase();
    if (!Number.isFinite(amount)) return ctx.reply('Usage: .currency 100 USD NGN');
    try {
      const data = await fetchJson(`https://open.er-api.com/v6/latest/${from}`, {}, 8000);
      const rate = data?.rates?.[to];
      if (!rate) throw new Error('empty');
      return ctx.reply(`💱 ${amount.toLocaleString()} ${from} = *${(amount * rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${to}*\nRate: 1 ${from} = ${rate} ${to}`);
    } catch {
      if (fallbackRates[from] && fallbackRates[to]) {
        const value = (amount / fallbackRates[from]) * fallbackRates[to];
        return ctx.reply(`💱 ${amount.toLocaleString()} ${from} ≈ *${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${to}* (offline estimate, confirm before paying)`);
      }
      return ctx.reply('💱 Currency service is busy, or that currency code is unknown. Try: .currency 100 USD NGN');
    }
  }),
  cmd('km2miles', [], 'TOOLS', 'Kilometres to miles', async (ctx) => needNum(ctx, 'Usage: .km2miles 10') || ctx.reply(`🛣️ ${num(ctx)} km = *${(num(ctx) * 0.621371).toFixed(2)} miles*`)),
  cmd('miles2km', [], 'TOOLS', 'Miles to kilometres', async (ctx) => needNum(ctx, 'Usage: .miles2km 10') || ctx.reply(`🛣️ ${num(ctx)} miles = *${(num(ctx) * 1.60934).toFixed(2)} km*`)),
  cmd('kg2lb', [], 'TOOLS', 'Kilograms to pounds', async (ctx) => needNum(ctx, 'Usage: .kg2lb 70') || ctx.reply(`⚖️ ${num(ctx)} kg = *${(num(ctx) * 2.20462).toFixed(2)} lb*`)),
  cmd('lb2kg', [], 'TOOLS', 'Pounds to kilograms', async (ctx) => needNum(ctx, 'Usage: .lb2kg 150') || ctx.reply(`⚖️ ${num(ctx)} lb = *${(num(ctx) * 0.453592).toFixed(2)} kg*`)),
  cmd('c2f', [], 'TOOLS', 'Celsius to Fahrenheit', async (ctx) => needNum(ctx, 'Usage: .c2f 30') || ctx.reply(`🌡️ ${num(ctx)}°C = *${(num(ctx) * 9 / 5 + 32).toFixed(1)}°F*`)),
  cmd('f2c', [], 'TOOLS', 'Fahrenheit to Celsius', async (ctx) => needNum(ctx, 'Usage: .f2c 86') || ctx.reply(`🌡️ ${num(ctx)}°F = *${((num(ctx) - 32) * 5 / 9).toFixed(1)}°C*`)),
  cmd('timecity', ['worldtime'], 'TOOLS', 'Current time in a city', async (ctx) => {
    const city = ctx.text || 'Lagos';
    const zones = { lagos: 'Africa/Lagos', abuja: 'Africa/Lagos', london: 'Europe/London', 'new york': 'America/New_York', dubai: 'Asia/Dubai', tokyo: 'Asia/Tokyo', berlin: 'Europe/Berlin', paris: 'Europe/Paris', accra: 'Africa/Accra', nairobi: 'Africa/Nairobi', johannesburg: 'Africa/Johannesburg', toronto: 'America/Toronto', sydney: 'Australia/Sydney', mumbai: 'Asia/Kolkata', beijing: 'Asia/Shanghai' };
    const zone = zones[city.toLowerCase()] || city;
    try {
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'full', timeStyle: 'medium' }).format(new Date());
      return ctx.reply(`🕐 *${city}*: ${time}`);
    } catch {
      return ctx.reply('🕐 Unknown city. Try: .timecity London / .timecity Dubai / .timecity Tokyo');
    }
  }),
  cmd('date', ['today', 'datetoday'], 'TOOLS', 'Today\'s date', async (ctx) =>
    ctx.reply(`📅 ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'full' }).format(new Date())} (Lagos)`)),
  cmd('agecalc', ['age'], 'TOOLS', 'Age calculator', async (ctx) => {
    const born = new Date(ctx.args[0]);
    if (Number.isNaN(born.getTime())) return ctx.reply('Usage: .agecalc 2004-05-17');
    const now = new Date();
    let years = now.getFullYear() - born.getFullYear();
    if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) years--;
    const days = Math.floor((now - born) / 86400000);
    return ctx.reply(`🎂 Age: *${years} years*\n📅 Days lived: *${days.toLocaleString()}*\n🎉 Next birthday: ${new Date(now.getFullYear() + (now > new Date(now.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0), born.getMonth(), born.getDate()).toDateString()}`);
  }),
  cmd('bmi', [], 'TOOLS', 'BMI calculator', async (ctx) => {
    const weight = num(ctx); const height = num(ctx, 1);
    if (!weight || !height) return ctx.reply('Usage: .bmi 70 1.75  (weight kg, height metres)');
    const bmi = weight / (height * height);
    const label = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy weight ✅' : bmi < 30 ? 'Overweight' : 'Obese';
    return ctx.reply(`⚖️ BMI: *${bmi.toFixed(1)}* — ${label}`);
  }),
  cmd('percentage', ['percent'], 'TOOLS', 'Percentage calculator', async (ctx) => {
    const part = num(ctx); const whole = num(ctx, 1);
    if (!Number.isFinite(part) || !whole) return ctx.reply('Usage: .percentage 25 200  (25 is what % of 200?)');
    return ctx.reply(`📊 ${part} is *${((part / whole) * 100).toFixed(2)}%* of ${whole}`);
  }),
  cmd('discount', [], 'TOOLS', 'Discount price calculator', async (ctx) => {
    const price = num(ctx); const off = num(ctx, 1);
    if (!Number.isFinite(price) || !Number.isFinite(off)) return ctx.reply('Usage: .discount 10000 20  (price, % off)');
    return ctx.reply(`🏷️ Price ₦${price.toLocaleString()} with ${off}% off = *₦${(price * (1 - off / 100)).toLocaleString()}*\nYou save ₦${(price * off / 100).toLocaleString()}`);
  }),
  cmd('loan', ['loancalc'], 'TOOLS', 'Loan repayment calculator', async (ctx) => {
    const principal = num(ctx); const rate = num(ctx, 1); const months = num(ctx, 2);
    if (!principal || !Number.isFinite(rate) || !months) return ctx.reply('Usage: .loan 100000 10 12  (amount, yearly % rate, months)');
    const r = rate / 100 / 12;
    const monthly = r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
    return ctx.reply(`🏦 Loan ₦${principal.toLocaleString()} at ${rate}% for ${months} months\n💳 Monthly: *₦${monthly.toLocaleString(undefined, { maximumFractionDigits: 0 })}*\nTotal repaid: ₦${(monthly * months).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
  }),
  cmd('tipcalc', ['tip'], 'TOOLS', 'Tip calculator', async (ctx) => {
    const bill = num(ctx); const pctTip = num(ctx, 1) || 10; const people = num(ctx, 2) || 1;
    if (!bill) return ctx.reply('Usage: .tipcalc 5000 10 2  (bill, tip %, people)');
    const total = bill * (1 + pctTip / 100);
    return ctx.reply(`🧾 Bill ₦${bill.toLocaleString()} + ${pctTip}% tip = *₦${total.toLocaleString()}*\nPer person (${people}): ₦${(total / people).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
  }),
  cmd('binary', ['tobinary'], 'TOOLS', 'Text to binary', async (ctx) =>
    ctx.reply(ctx.text ? `💻 ${[...ctx.text].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ')}` : 'Usage: .binary hello')),
  cmd('unbinary', ['frombinary'], 'TOOLS', 'Binary to text', async (ctx) => {
    const parts = ctx.text.trim().split(/\s+/).filter(Boolean);
    if (!parts.length || parts.some((p) => !/^[01]+$/.test(p))) return ctx.reply('Usage: .unbinary 01101000 01101001');
    return ctx.reply(`💻 ${parts.map((p) => String.fromCharCode(parseInt(p, 2))).join('')}`);
  }),
  cmd('hex', ['tohex'], 'TOOLS', 'Text to hex', async (ctx) =>
    ctx.reply(ctx.text ? `🔡 ${Buffer.from(ctx.text).toString('hex')}` : 'Usage: .hex hello')),
  cmd('unhex', ['fromhex'], 'TOOLS', 'Hex to text', async (ctx) => {
    const clean = ctx.text.replace(/\s+/g, '');
    if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2) return ctx.reply('Usage: .unhex 68656c6c6f');
    return ctx.reply(`🔡 ${Buffer.from(clean, 'hex').toString('utf8')}`);
  }),
  cmd('morse', ['tomorse'], 'TOOLS', 'Text to Morse code', async (ctx) =>
    ctx.reply(ctx.text ? `📡 ${ctx.text.toLowerCase().split(' ').map((w) => [...w].map((c) => morseMap[c] || '').join(' ')).join(' / ')}` : 'Usage: .morse hello')),
  cmd('unmorse', ['frommorse'], 'TOOLS', 'Morse code to text', async (ctx) =>
    ctx.reply(ctx.text ? `📡 ${ctx.text.split('/').map((w) => w.trim().split(/\s+/).map((c) => morseReverse[c] || '').join('')).join(' ')}` : 'Usage: .unmorse .... . .-.. .-.. ---')),
  cmd('urlencode', [], 'TOOLS', 'URL-encode text', async (ctx) => ctx.reply(ctx.text ? `🔗 ${encodeURIComponent(ctx.text)}` : 'Usage: .urlencode hello world')),
  cmd('urldecode', [], 'TOOLS', 'URL-decode text', async (ctx) => {
    try { return ctx.reply(ctx.text ? `🔗 ${decodeURIComponent(ctx.text)}` : 'Usage: .urldecode hello%20world'); }
    catch { return ctx.reply('⚠️ That is not valid URL encoding.'); }
  }),
  cmd('jsonformat', ['json'], 'TOOLS', 'Format JSON', async (ctx) => {
    try { return ctx.reply(`🧾 \`\`\`${JSON.stringify(JSON.parse(ctx.text), null, 2).slice(0, 3000)}\`\`\``); }
    catch { return ctx.reply('Usage: .jsonformat {"name":"NBA","level":10}'); }
  }),
  cmd('md5', [], 'TOOLS', 'MD5 hash of text', async (ctx) =>
    ctx.reply(ctx.text ? `🔐 MD5: \`${crypto.createHash('md5').update(ctx.text).digest('hex')}\`` : 'Usage: .md5 hello')),
  cmd('sha256', ['hash'], 'TOOLS', 'SHA-256 hash of text', async (ctx) =>
    ctx.reply(ctx.text ? `🔐 SHA-256: \`${crypto.createHash('sha256').update(ctx.text).digest('hex')}\`` : 'Usage: .sha256 hello')),
  cmd('synonym', ['synonyms'], 'TOOLS', 'Synonyms of a word', async (ctx) => {
    if (!ctx.args[0]) return ctx.reply('Usage: .synonym happy');
    try {
      const data = await fetchJson(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(ctx.args[0])}&max=10`, {}, 8000);
      if (!data.length) throw new Error('empty');
      return ctx.reply(`📚 Synonyms of *${ctx.args[0]}*: ${data.map((d) => d.word).join(', ')}`);
    } catch { return ctx.reply('📚 No synonyms found for that word.'); }
  }),
  cmd('antonym', ['antonyms', 'opposite'], 'TOOLS', 'Antonyms of a word', async (ctx) => {
    if (!ctx.args[0]) return ctx.reply('Usage: .antonym hot');
    try {
      const data = await fetchJson(`https://api.datamuse.com/words?rel_ant=${encodeURIComponent(ctx.args[0])}&max=10`, {}, 8000);
      if (!data.length) throw new Error('empty');
      return ctx.reply(`📚 Antonyms of *${ctx.args[0]}*: ${data.map((d) => d.word).join(', ')}`);
    } catch { return ctx.reply('📚 No antonyms found for that word.'); }
  }),
  cmd('btcprice', [], 'TOOLS', 'Bitcoin price', async (ctx) => {
    try {
      const data = await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,ngn&include_24hr_change=true', {}, 8000);
      const r = data.bitcoin;
      return ctx.reply(`₿ *Bitcoin*\n💵 $${r.usd.toLocaleString()}\n🇳🇬 ₦${r.ngn.toLocaleString()}\n📈 24h: ${r.usd_24h_change?.toFixed(2)}%`);
    } catch { return ctx.reply('₿ Price service is busy. Try .crypto bitcoin'); }
  }),
  cmd('ethprice', [], 'TOOLS', 'Ethereum price', async (ctx) => {
    try {
      const data = await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd,ngn&include_24hr_change=true', {}, 8000);
      const r = data.ethereum;
      return ctx.reply(`Ξ *Ethereum*\n💵 $${r.usd.toLocaleString()}\n🇳🇬 ₦${r.ngn.toLocaleString()}\n📈 24h: ${r.usd_24h_change?.toFixed(2)}%`);
    } catch { return ctx.reply('Ξ Price service is busy. Try .crypto ethereum'); }
  }),
  cmd('ipinfo', ['myip'], 'TOOLS', 'Public IP info lookup', async (ctx) => {
    const ip = ctx.args[0] || '';
    if (ip && !/^[\d.]+$/.test(ip)) return ctx.reply('Usage: .ipinfo 8.8.8.8  (public IPs only)');
    try {
      const data = await fetchJson(`https://ipapi.co/${ip}/json/`, {}, 8000);
      if (data.error) throw new Error('bad');
      return ctx.reply(`🌐 *IP Info*\nIP: ${data.ip}\n📍 ${data.city || ''}, ${data.region || ''}, ${data.country_name || ''}\n🏢 ${data.org || ''}\n🕐 ${data.timezone || ''}`);
    } catch { return ctx.reply('🌐 IP lookup failed. Try: .ipinfo 8.8.8.8'); }
  }),
  cmd('screenshot', ['ssweb', 'ss'], 'TOOLS', 'Screenshot a website', async (ctx) => {
    if (!/^https?:\/\//.test(ctx.text)) return ctx.reply('Usage: .screenshot https://nba-jasper-tech-store.neocities.org/');
    await ctx.reply('📸 Taking screenshot, please wait...');
    try {
      const image = await fetchBuffer(`https://image.thum.io/get/width/1024/${ctx.text}`, {}, 45000);
      if (image.length < 1000) throw new Error('empty');
      return ctx.send({ image, caption: `📸 ${ctx.text}` });
    } catch { return ctx.reply('📸 Screenshot service is busy right now. Try again later.'); }
  }),
  cmd('carbon', ['codeimg'], 'TOOLS', 'Code to pretty image', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .carbon console.log("NBA JASPER")');
    if (!(await getSharp())) return ctx.reply(sharpError);
    try {
      const sharp = await getSharp();
      const lines = ctx.text.slice(0, 400).split('\n').slice(0, 12);
      const svg = `<svg width="1024" height="${160 + lines.length * 44}" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" rx="24" fill="#0d1117"/>
        <circle cx="48" cy="44" r="14" fill="#ff5f57"/><circle cx="96" cy="44" r="14" fill="#febc2e"/><circle cx="144" cy="44" r="14" fill="#28c840"/>
        ${lines.map((l, i) => `<text x="48" y="${130 + i * 44}" font-family="DejaVu Sans Mono, monospace" font-size="30" fill="#e6edf3">${esc(l) || ' '}</text>`).join('')}
      </svg>`;
      const image = await sharp(Buffer.from(svg)).png().toBuffer();
      return ctx.send({ image, caption: '💻 Code image by NBA JASPER BOT' });
    } catch { return ctx.reply('💻 I could not render that code image.'); }
  }),
  ...Object.entries(textStyles).map(([name, fn]) =>
    cmd(name, [], 'TOOLS', `${name.replace('text', '')} text style`, async (ctx) =>
      ctx.reply(ctx.text ? fn(ctx.text) : `Usage: .${name} NBA JASPER`))),
  cmd('wordcount', ['words'], 'TOOLS', 'Count words and characters', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .wordcount your text here');
    return ctx.reply(`🔢 Words: *${ctx.text.trim().split(/\s+/).length}*\nCharacters: *${ctx.text.length}*\nSentences: *${(ctx.text.match(/[.!?]+/g) || []).length || 1}*`);
  }),
  cmd('randomcolor', ['color'], 'TOOLS', 'Random colour with preview', async (ctx) => {
    const hex = `#${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (await getSharp()) {
      try {
        const sharp = await getSharp();
        const image = await sharp({ create: { width: 600, height: 400, channels: 3, background: hex } }).png().toBuffer();
        return ctx.send({ image, caption: `🎨 Colour: *${hex}*` });
      } catch { /* text fallback */ }
    }
    return ctx.reply(`🎨 Random colour: *${hex}*`);
  }),

  // ---------- MAKER ----------
  ...Object.entries(logoStyles).map(([name, [stops, accent]]) =>
    cmd(name, [], 'MAKER', `${name.replace('logo', '')} style logo`, async (ctx) => {
      if (!ctx.text) return ctx.reply(`Usage: .${name} NBA JASPER`);
      if (!(await getSharp())) return ctx.reply(sharpError);
      const image = await styledLogo(ctx.text, stops, accent);
      return ctx.send({ image, caption: `🎨 ${name} logo for *${ctx.text}*` });
    })),
  cmd('brat', [], 'MAKER', 'Brat-style text image', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .brat nba jasper');
    if (!(await getSharp())) return ctx.reply(sharpError);
    const sharp = await getSharp();
    const svg = `<svg width="900" height="900" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#8ace00"/>
      <text x="50%" y="52%" font-family="DejaVu Sans, Arial, sans-serif" font-size="92" fill="#000"
        text-anchor="middle" dominant-baseline="middle">${esc(ctx.text.slice(0, 40).toLowerCase())}</text></svg>`;
    const image = await sharp(Buffer.from(svg)).png().toBuffer();
    return ctx.send({ image, caption: '🟩 Brat style by NBA JASPER BOT' });
  }),
  cmd('qc', ['quotely', 'quotemaker'], 'MAKER', 'Quote card image', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .qc Discipline beats motivation');
    if (!(await getSharp())) return ctx.reply(sharpError);
    const sharp = await getSharp();
    const words = ctx.text.slice(0, 120).split(' ');
    const lines = [];
    let line = '';
    for (const w of words) { if ((line + ' ' + w).length > 26) { lines.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
    if (line) lines.push(line);
    const svg = `<svg width="1080" height="1080" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#0b1026"/><stop offset="1" stop-color="#4c1d95"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <text x="50%" y="220" font-family="DejaVu Sans, Arial, sans-serif" font-size="160" fill="#ec4899" text-anchor="middle">“</text>
      ${lines.slice(0, 6).map((l, i) => `<text x="50%" y="${400 + i * 84}" font-family="DejaVu Sans, Arial, sans-serif" font-size="60" font-weight="bold" fill="#ffffff" text-anchor="middle">${esc(l)}</text>`).join('')}
      <text x="50%" y="980" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" fill="#c4b5fd" text-anchor="middle">— NBA JASPER BOT</text></svg>`;
    const image = await sharp(Buffer.from(svg)).png().toBuffer();
    return ctx.send({ image, caption: '💬 Quote card by NBA JASPER BOT' });
  }),
  cmd('wanted', [], 'MAKER', 'Wanted poster from image', async (ctx) => poster(ctx, 'WANTED', '#facc15')),
  cmd('jail', [], 'MAKER', 'Jail poster from image', async (ctx) => poster(ctx, 'JAILED', '#e5e7eb')),
  cmd('triggered', [], 'MAKER', 'Triggered poster from image', async (ctx) => poster(ctx, 'TRIGGERED', '#ef4444')),
  cmd('wasted', [], 'MAKER', 'Wasted poster from image', async (ctx) => poster(ctx, 'WASTED', '#f97316')),
  cmd('circlecrop', ['circle'], 'MAKER', 'Circle-crop an image', async (ctx) => {
    if (!(await getSharp())) return ctx.reply(sharpError);
    const buffer = await quotedBuffer(ctx);
    if (!buffer) return ctx.reply('🖼️ Reply to an image with .circlecrop');
    try {
      const sharp = await getSharp();
      const mask = Buffer.from('<svg width="800" height="800"><circle cx="400" cy="400" r="400" fill="#fff"/></svg>');
      const image = await sharp(buffer).rotate().resize(800, 800, { fit: 'cover' })
        .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
      return ctx.send({ image, caption: '⭕ Circle crop by NBA JASPER BOT' });
    } catch { return ctx.reply('⚠️ I could not process that image.'); }
  }),
  cmd('blurimg', ['blur'], 'MAKER', 'Blur an image', async (ctx) => imageEffect(ctx, 'Blurred image', (s) => s.blur(12))),
  cmd('grayimg', ['grayscale', 'bw'], 'MAKER', 'Black and white image', async (ctx) => imageEffect(ctx, 'Black & white', (s) => s.grayscale())),
  cmd('invertimg', ['invert', 'negative'], 'MAKER', 'Invert image colours', async (ctx) => imageEffect(ctx, 'Inverted image', (s) => s.negate())),
  cmd('sepiaimg', ['sepia'], 'MAKER', 'Sepia vintage image', async (ctx) => imageEffect(ctx, 'Sepia image', (s) => s.recomb([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]]))),
  cmd('resizeimg', ['resize'], 'MAKER', 'Resize an image', async (ctx) => {
    const width = Math.min(2048, Math.max(64, parseInt(ctx.args[0], 10) || 512));
    return imageEffect(ctx, `Resized to ${width}px wide`, (s) => s.resize({ width }));
  }),
  cmd('rotateimg', ['rotate'], 'MAKER', 'Rotate an image', async (ctx) => {
    const angle = parseInt(ctx.args[0], 10) || 90;
    return imageEffect(ctx, `Rotated ${angle}°`, (s) => s.rotate(angle, { background: '#000000' }));
  }),
  cmd('flipimg', [], 'MAKER', 'Flip an image', async (ctx) => imageEffect(ctx, 'Flipped image', (s) => s.flop())),

  // ---------- AUDIO ----------
  ...Object.keys(audioEffects).map((name) =>
    cmd(name, [], 'AUDIO', `${name} voice effect`, async (ctx) => audioEffect(ctx, name))),
];
