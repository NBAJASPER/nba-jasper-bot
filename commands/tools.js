import QRCode from 'qrcode';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { safeCalc, fetchJson, fetchBuffer, fetchText, pick } from '../lib/utils.js';
import { getSharp, sharpError, textStickerBuffer, logoBuffer, imageToStickerBuffer, stickerToImageBuffer } from '../lib/media.js';
import { loadSettings, saveSettings } from '../lib/settings.js';

const FREE_DAILY = { imagine: 3, logo: 3 };
function checkFreeLimit(ctx, kind) {
  if (ctx.isPremium) return true;
  const s = loadSettings();
  const today = new Date().toDateString();
  s.usage[ctx.sender] ||= { date: today, imagine: 0, logo: 0 };
  const u = s.usage[ctx.sender];
  if (u.date !== today) { u.date = today; u.imagine = 0; u.logo = 0; }
  if ((u[kind] || 0) >= FREE_DAILY[kind]) return false;
  u[kind] = (u[kind] || 0) + 1;
  saveSettings();
  return true;
}
const limitText = (kind) => `👑 Free limit reached: ${FREE_DAILY[kind]} ${kind} per day. Premium is unlimited — type .premium to upgrade (₦1,000/30 days, OPay 9150984798).`;

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });

async function quotedMediaBuffer(ctx) {
  const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const direct = ctx.msg.message?.imageMessage || ctx.msg.message?.stickerMessage;
  const mediaMsg = quoted?.imageMessage || quoted?.stickerMessage || direct;
  if (!mediaMsg) return null;
  try {
    const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
    const fakeMsg = { key: ctx.msg.key, message: quoted || ctx.msg.message };
    return await downloadMediaMessage(fakeMsg, 'buffer', {});
  } catch {
    return null;
  }
}

const fancyStyles = [
  (s) => s.replace(/[a-z]/gi, (c) => String.fromCodePoint((c <= 'Z' ? 0x1D400 : 0x1D41A) + (c.toLowerCase().charCodeAt(0) - 97))),
  (s) => s.replace(/[a-z]/gi, (c) => String.fromCodePoint((c <= 'Z' ? 0x1D434 : 0x1D44E) + (c.toLowerCase().charCodeAt(0) - 97))),
  (s) => s.split('').join(' '),
  (s) => `✨ ${s.toUpperCase()} ✨`,
  (s) => s.replace(/[a-z]/gi, (c) => String.fromCodePoint((c <= 'Z' ? 0x1D538 : 0x1D552) + (c.toLowerCase().charCodeAt(0) - 97))),
];

export default [
  cmd('qr', ['qrcode'], 'TOOLS', 'Make QR code from text', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .qr https://nba-jasper-tech-store.neocities.org/');
    const buffer = await QRCode.toBuffer(ctx.text, { width: 512, margin: 2 });
    return ctx.send({ image: buffer, caption: `🔳 QR for: ${ctx.text}` });
  }),
  cmd('calc', ['calculate'], 'TOOLS', 'Calculator', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .calc 5000+2500*2');
    try { return ctx.reply(`🧮 ${ctx.text} = *${safeCalc(ctx.text)}*`); }
    catch (e) { return ctx.reply(`⚠️ ${e.message}`); }
  }),
  cmd('translate', ['trt'], 'TOOLS', 'Translate text', async (ctx) => {
    const parts = ctx.text.split(/\s+/).filter(Boolean);
    let lang = 'en';
    if (/^[a-z]{2}$/i.test(parts[0] || '') && parts.length > 1) lang = parts.shift().toLowerCase();
    const text = parts.join(' ');
    if (!text) return ctx.reply('Usage: .translate yo Good morning\nLanguage codes: en, yo (Yoruba), ha (Hausa), ig (Igbo), fr, es, de (German)');
    try {
      const data = await fetchJson(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=autodetect|${lang}`);
      const out = data?.responseData?.translatedText;
      if (!out) throw new Error('empty');
      return ctx.reply(`🌍 *${lang}:* ${out}`);
    } catch { return ctx.reply('🌍 The translation service is not responding right now. Try again later.'); }
  }),
  cmd('sticker', ['s', 'stiker'], 'TOOLS', 'Image to sticker', async (ctx) => {
    if (!(await getSharp())) return ctx.reply(sharpError);
    const buffer = await quotedMediaBuffer(ctx);
    if (!buffer) return ctx.reply('🖼️ Reply to an image with .sticker, or send an image with caption .sticker');
    try {
      const sticker = await imageToStickerBuffer(buffer);
      return ctx.send({ sticker });
    } catch { return ctx.reply('⚠️ I could not convert that image. Try a JPG or PNG.'); }
  }),
  cmd('toimg', ['toimage'], 'TOOLS', 'Sticker to image', async (ctx) => {
    if (!(await getSharp())) return ctx.reply(sharpError);
    const buffer = await quotedMediaBuffer(ctx);
    if (!buffer) return ctx.reply('🖼️ Reply to a sticker with .toimg');
    try {
      const image = await stickerToImageBuffer(buffer);
      return ctx.send({ image, caption: '🖼️ Here is your image.' });
    } catch { return ctx.reply('⚠️ I could not convert that sticker.'); }
  }),
  cmd('attp', [], 'TOOLS', 'Animated-style text sticker', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .attp NBA JASPER');
    if (!(await getSharp())) return ctx.reply(sharpError);
    const sticker = await textStickerBuffer(ctx.text, { bg: '#ec4899' });
    return ctx.send({ sticker });
  }),
  cmd('ttp', [], 'TOOLS', 'Text sticker', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .ttp Hello');
    if (!(await getSharp())) return ctx.reply(sharpError);
    const sticker = await textStickerBuffer(ctx.text, { bg: '#2563eb' });
    return ctx.send({ sticker });
  }),
  cmd('logo', ['logomaker'], 'TOOLS', 'Make a branded logo image (free daily limit, premium unlimited)', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .logo NBA JASPER');
    if (!checkFreeLimit(ctx, 'logo')) return ctx.reply(limitText('logo'));
    if (!(await getSharp())) return ctx.reply(sharpError);
    const image = await logoBuffer(ctx.text);
    return ctx.send({ image, caption: `🎨 Logo for *${ctx.text}*` });
  }),
  cmd('fancy', ['font', 'style'], 'TOOLS', 'Fancy text styles', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .fancy NBA JASPER');
    return ctx.reply(fancyStyles.map((f, i) => `${i + 1}. ${f(ctx.text)}`).join('\n'));
  }),
  cmd('reverse', ['rev'], 'TOOLS', 'Reverse text', async (ctx) =>
    ctx.reply(ctx.text ? [...ctx.text].reverse().join('') : 'Usage: .reverse hello')),
  cmd('emojimix', ['mix'], 'TOOLS', 'Mix two emojis', async (ctx) => {
    const emojis = [...ctx.text].filter((c) => /\p{Extended_Pictographic}/u.test(c));
    if (emojis.length < 2) return ctx.reply('Usage: .emojimix 😂🔥');
    return ctx.reply(`${emojis[0]} + ${emojis[1]} = ${emojis[0]}${emojis[1]} ✨\nTip: in WhatsApp, tap the sticker icon and search the two emojis for a real mixed sticker.`);
  }),
  cmd('tts', ['speak'], 'TOOLS', 'Text to speech voice note', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .tts Hello everyone');
    try {
      const audio = await fetchBuffer(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${encodeURIComponent(ctx.text.slice(0, 200))}`);
      return ctx.send({ audio, mimetype: 'audio/mpeg', ptt: true });
    } catch { return ctx.reply('🔊 The voice service is not responding right now. Try again later.'); }
  }),
  cmd('lyrics', ['lyric'], 'TOOLS', 'Song lyrics search', async (ctx) => {
    const [artist, ...rest] = ctx.text.split('-').map((s) => s.trim());
    const title = rest.join('-').trim();
    if (!artist || !title) return ctx.reply('Usage: .lyrics Artist - Song title');
    try {
      const data = await fetchJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`, {}, 15000);
      if (!data.lyrics) throw new Error('empty');
      return ctx.reply(`🎵 *${artist} — ${title}*\n\n${data.lyrics.slice(0, 3500)}`);
    } catch { return ctx.reply('🎵 Lyrics not found for that song. Check the artist and title spelling.'); }
  }),
  cmd('define', ['dictionary'], 'TOOLS', 'Dictionary definition', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .define legend');
    try {
      const data = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(ctx.args[0])}`);
      const entry = data[0];
      const meaning = entry.meanings?.[0];
      const def = meaning?.definitions?.[0];
      return ctx.reply(`📖 *${entry.word}* (${meaning?.partOfSpeech || ''})\n${def?.definition || 'No definition found.'}${def?.example ? `\nExample: ${def.example}` : ''}`);
    } catch { return ctx.reply('📖 Word not found. Check the spelling.'); }
  }),
  cmd('crypto', ['btc'], 'TOOLS', 'Crypto price', async (ctx) => {
    const coin = (ctx.args[0] || 'bitcoin').toLowerCase();
    try {
      const data = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=usd,ngn&include_24hr_change=true`);
      const row = data[coin];
      if (!row) throw new Error('empty');
      return ctx.reply(`🪙 *${coin}*\n💵 $${row.usd?.toLocaleString()}\n🇳🇬 ₦${row.ngn?.toLocaleString()}\n📈 24h: ${row.usd_24h_change?.toFixed(2)}%`);
    } catch { return ctx.reply('🪙 Coin not found. Try: .crypto bitcoin / .crypto ethereum / .crypto solana'); }
  }),
  cmd('password', ['pw', 'genpass'], 'TOOLS', 'Generate a strong password', async (ctx) => {
    const len = Math.min(64, Math.max(8, parseInt(ctx.args[0], 10) || 16));
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%*?';
    const pw = Array.from(crypto.randomBytes(len)).map((b) => chars[b % chars.length]).join('');
    return ctx.reply(`🔐 *Generated password (${len} characters):*\n\`\`\`${pw}\`\`\`\nStore it safely. Do not share it.`);
  }),
  cmd('uuid', [], 'TOOLS', 'Generate a UUID', async (ctx) => ctx.reply(`🆔 \`\`\`${crypto.randomUUID()}\`\`\``)),
  cmd('base64', ['encode'], 'TOOLS', 'Encode text to base64', async (ctx) =>
    ctx.reply(ctx.text ? `🔤 \`\`\`${Buffer.from(ctx.text).toString('base64')}\`\`\`` : 'Usage: .base64 hello')),
  cmd('unbase64', ['decode'], 'TOOLS', 'Decode base64 text', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .unbase64 aGVsbG8=');
    try { return ctx.reply(`🔤 ${Buffer.from(ctx.text, 'base64').toString('utf8')}`); }
    catch { return ctx.reply('⚠️ That is not valid base64.'); }
  }),
  cmd('shorten', ['shorturl'], 'TOOLS', 'Shorten a link', async (ctx) => {
    if (!/^https?:\/\//.test(ctx.text)) return ctx.reply('Usage: .shorten https://example.com/long-link');
    try {
      const data = await fetchJson(`https://is.gd/create.php?format=json&url=${encodeURIComponent(ctx.text)}`);
      if (!data.shorturl) throw new Error('empty');
      return ctx.reply(`🔗 Short link: ${data.shorturl}`);
    } catch { return ctx.reply('🔗 The shortening service is not responding right now. Try again later.'); }
  }),
  cmd('ai', ['gpt', 'chatgpt'], 'AI', 'Chat with AI: .ai <question>', async (ctx) => {
    if (!ctx.text) return ctx.reply('🤖 Ask me something: .ai How can I improve my aim?');
    const system = 'You are NBA JASPER BOT, a friendly assistant. Reply briefly and helpfully in plain English.';
    try {
      if (config.openaiKey) {
        const data = await fetchJson('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${config.openaiKey}` },
          body: JSON.stringify({ model: config.openaiModel, messages: [{ role: 'system', content: system }, { role: 'user', content: ctx.text.slice(0, 1000) }] }),
        }, 30000);
        const out = data.choices?.[0]?.message?.content;
        if (out) return ctx.reply(`🤖 ${out}`);
        throw new Error('empty');
      }
      // Free fallback. Quota/limit text from the provider is never shown.
      const out = (await fetchText(`https://text.pollinations.ai/${encodeURIComponent(`${system}\n\n${ctx.text.slice(0, 1000)}`)}`, 30000)).trim();
      if (!out || /free limit|unlimited replies|pollinations/i.test(out)) throw new Error('busy');
      return ctx.reply(`🤖 ${out.slice(0, 3500)}`);
    } catch {
      return ctx.reply('🤖 AI is busy right now. Try again in a minute, or use .joke, .riddle or .menu.');
    }
  }),
  cmd('imagine', ['dalle', 'flux', 'aiimage'], 'AI', 'AI image from text (free daily limit, premium unlimited)', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .imagine anime esports legend with neon lights');
    if (!checkFreeLimit(ctx, 'imagine')) return ctx.reply(limitText('imagine'));
    try {
      const seed = Math.floor(Math.random() * 1000000);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(ctx.text)}?width=1024&height=1024&seed=${seed}&nologo=true`;
      const image = await fetchBuffer(url, {}, 60000);
      if (image.length < 1000) throw new Error('empty');
      return ctx.send({ image, caption: `🎨 *${ctx.text}*` });
    } catch { return ctx.reply('🎨 The image service is busy right now. Try again in a minute.'); }
  }),
  cmd('play', ['song', 'ytmp3', 'ytmp4', 'video'], 'MEDIA', 'Music/video info (no downloader)', async (ctx) =>
    ctx.reply('🎵 This bot does not download from YouTube/TikTok/IG — that can break their rules and carries a high ban and copyright risk.\nUse the official apps to play, save or share. Try .lyrics Artist - Song for lyrics.')),
  cmd('tiktok', ['tt', 'ig', 'instagram', 'fb', 'facebook'], 'MEDIA', 'Social links (no downloader)', async (ctx) =>
    ctx.reply(`📱 This bot does not download from TikTok/IG/Facebook. Use the app's own save/share button.\n🎵 Follow the store on TikTok: ${config.store.tiktok}`)),
];
