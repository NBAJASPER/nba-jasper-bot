import QRCode from 'qrcode';
import { config } from '../config.js';
import { safeCalc, fetchJson } from '../lib/utils.js';

const cmd = (name, aliases, category, desc, run) => ({ name, aliases, category, desc, run });

const stub = (title, note) => async (ctx) => ctx.reply(`🛠️ *${title}*\n${note}`);

export default [
  cmd('qr', ['qrcode'], 'TOOLS', 'Make QR code from text', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .qr https://nba-jasper-tech-store.neocities.org/');
    const buffer = await QRCode.toBuffer(ctx.text, { width: 512, margin: 2 });
    return ctx.sock.sendMessage(ctx.jid, { image: buffer, caption: `🔳 QR for: ${ctx.text}` }, { quoted: ctx.msg });
  }),
  cmd('calc', ['calculate'], 'TOOLS', 'Calculator', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .calc 5000+2500*2');
    try { return ctx.reply(`🧮 ${ctx.text} = *${safeCalc(ctx.text)}*`); }
    catch (e) { return ctx.reply(`⚠️ ${e.message}`); }
  }),
  cmd('translate', ['trt'], 'TOOLS', 'Translate text', async (ctx) => {
    // .translate yo Good morning  /  .translate Good morning (to English)
    const parts = ctx.text.split(/\s+/);
    let lang = 'en';
    if (/^[a-z]{2}$/i.test(parts[0] || '') && parts.length > 1) lang = parts.shift().toLowerCase();
    const text = parts.join(' ');
    if (!text) return ctx.reply('Usage: .translate yo Good morning\nLanguage codes: en, yo (Yoruba), ha (Hausa), ig (Igbo), fr, es');
    try {
      const data = await fetchJson(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=autodetect|${lang}`);
      const out = data?.responseData?.translatedText;
      if (!out) throw new Error('empty');
      return ctx.reply(`🌍 *${lang}:* ${out}`);
    } catch { return ctx.reply('🌍 The translation service is not responding right now. Try again later.'); }
  }),
  cmd('sticker', ['s', 'stiker'], 'TOOLS', 'Image to sticker (stub)', stub('Sticker',
    'This light version does not include a media-conversion library, so stickers are not ready yet.\nTo add it: install `wa-sticker-formatter` + `sharp`, download the quoted image, convert it to webp, and send it as a sticker.\nFor now, use WhatsApp\'s own sticker maker: chat → sticker icon → create.')),
  cmd('toimg', ['toimage'], 'TOOLS', 'Sticker to image (stub)', stub('To Image',
    'This also needs a media library (sharp). Install `sharp`, download the quoted sticker, convert webp → png, and send it as an image.')),
  cmd('tts', ['speak'], 'TOOLS', 'Text to speech (stub)', stub('Text to Speech',
    'TTS needs a voice API key. Add your key in .env and wire it up in commands/tools.js.')),
  cmd('ai', ['gpt', 'chatgpt'], 'AI', 'Chat with AI (needs an API key)', async (ctx) => {
    if (!ctx.text) return ctx.reply('🤖 Ask me something: .ai How can I improve my aim?');
    if (!config.openaiKey) {
      return ctx.reply('🤖 AI is not set up yet. Owner: put OPENAI_API_KEY in the .env file, restart the bot, and then .ai will work.');
    }
    try {
      const data = await fetchJson('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.openaiKey}` },
        body: JSON.stringify({
          model: config.openaiModel,
          messages: [
            { role: 'system', content: 'You are NBA JASPER BOT, a friendly assistant for a Nigerian mobile gaming store. Reply briefly and helpfully in plain English.' },
            { role: 'user', content: ctx.text },
          ],
        }),
      }, 30000);
      return ctx.reply(`🤖 ${data.choices?.[0]?.message?.content || 'No reply from AI.'}`);
    } catch { return ctx.reply('🤖 The AI service is not responding, or the key is not correct. Check OPENAI_API_KEY.'); }
  }),
  cmd('imagine', ['dalle', 'flux'], 'AI', 'AI image (stub)', stub('AI Image',
    'Image generation needs an API key and billing. Add a key in .env and wire up the image endpoint in commands/tools.js.')),
  cmd('play', ['song', 'ytmp3', 'ytmp4', 'video'], 'MEDIA', 'Downloader (stub)', stub('Downloader',
    'There is no downloader in this bot — downloading from YouTube/TikTok/IG can break their rules and carries a high ban and copyright risk.\nPlease use the official apps to download or save.')),
  cmd('tiktok', ['tt', 'ig', 'instagram', 'fb', 'facebook'], 'MEDIA', 'Social downloader (stub)', stub('Social Downloader',
    'This bot does not download from TikTok/IG/Facebook. Use the app\'s own save/share button.')),
];
