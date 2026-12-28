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
    } catch { return ctx.reply('🌍 Translation service no respond now, try again later.'); }
  }),
  cmd('sticker', ['s', 'stiker'], 'TOOLS', 'Image to sticker (stub)', stub('Sticker',
    'This light version no carry media-conversion library, so sticker never ready yet.\nTo add am: install `wa-sticker-formatter` + `sharp`, download quoted image, convert to webp, send as sticker.\nFor now, WhatsApp own sticker maker dey: chat → sticker icon → create.')),
  cmd('toimg', ['toimage'], 'TOOLS', 'Sticker to image (stub)', stub('To Image',
    'This one need media library too (sharp). Install `sharp`, download quoted sticker, convert webp → png, send as image.')),
  cmd('tts', ['speak'], 'TOOLS', 'Text to speech (stub)', stub('Text to Speech',
    'TTS need voice API key. Add your key for .env and wire am for commands/tools.js.')),
  cmd('ai', ['gpt', 'chatgpt'], 'AI', 'Chat with AI (needs API key)', async (ctx) => {
    if (!ctx.text) return ctx.reply('🤖 Ask me something: .ai How I fit improve my aim?');
    if (!config.openaiKey) {
      return ctx.reply('🤖 AI never set up yet. Owner: put OPENAI_API_KEY for .env file, restart bot, then .ai go work.');
    }
    try {
      const data = await fetchJson('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.openaiKey}` },
        body: JSON.stringify({
          model: config.openaiModel,
          messages: [
            { role: 'system', content: 'You are NBA JASPER BOT, friendly assistant for a Nigerian mobile gaming store. Reply short and helpful, light Pidgin welcome.' },
            { role: 'user', content: ctx.text },
          ],
        }),
      }, 30000);
      return ctx.reply(`🤖 ${data.choices?.[0]?.message?.content || 'No reply from AI.'}`);
    } catch { return ctx.reply('🤖 AI service no respond / key no correct. Check OPENAI_API_KEY.'); }
  }),
  cmd('imagine', ['dalle', 'flux'], 'AI', 'AI image (stub)', stub('AI Image',
    'Image generation need API key + billing. Add key for .env and wire image endpoint for commands/tools.js.')),
  cmd('play', ['song', 'ytmp3', 'ytmp4', 'video'], 'MEDIA', 'Downloader (stub)', stub('Downloader',
    'Downloader no dey inside this bot — YouTube/TikTok/IG download fit break their rules and na big ban/copyright risk.\nUse the official apps to download/save, abeg.')),
  cmd('tiktok', ['tt', 'ig', 'instagram', 'fb', 'facebook'], 'MEDIA', 'Social downloader (stub)', stub('Social Downloader',
    'This bot no dey download from TikTok/IG/Facebook. Use the app own save/share button.')),
];
