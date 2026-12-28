import { fetchJson, pick, numberOf, targetJids } from '../lib/utils.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });

async function sendImageUrl(ctx, url, caption) {
  try {
    return await ctx.sock.sendMessage(ctx.jid, { image: { url }, caption }, { quoted: ctx.msg });
  } catch {
    return ctx.reply(`${caption}\n${url}`);
  }
}

// Anime reaction GIFs/images from nekos.best (free, no key), with waifu.pics
// and a text fallback so the command always answers something.
const reactionText = {
  shinobu: '🦋 Shinobu appears quietly...', megumin: '💥 EXPLOSION!', bully: '😈 teases',
  cuddle: '🥰 cuddles', cry: '😭 is crying', hug: '🤗 hugs', awoo: '🐺 awoo!',
  kiss: '😘 kisses', lick: '👅 licks', pat: '🫳 pats', smug: '😏 smug face',
  bonk: '🔨 bonk!', yeet: '💨 yeets', blush: '😳 blushing', smile: '😊 smiles',
  wave: '👋 waves', highfive: '🙌 high five', handhold: '🤝 holds hands',
  nom: '😋 nom nom', bite: '🦷 bites', glomp: '💞 glomps', slap: '👋 slap!',
  kill: '⚔️ finishes', happy: '😄 so happy', wink: '😉 winks', poke: '👉 pokes',
  dance: '💃 dancing', cringe: '😬 cringe', facepalm: '🤦 facepalm',
  husbando: '😍 husbando', kitsune: '🦊 kitsune',
};

async function reaction(ctx, type) {
  const [target] = targetJids(ctx);
  const who = target ? `@${numberOf(target)}` : '';
  const caption = `${reactionText[type] || type} ${who}`.trim();
  const mentions = target ? [target] : [];
  try {
    const data = await fetchJson(`https://nekos.best/api/v2/${type}`, {}, 8000);
    const url = data?.results?.[0]?.url;
    if (!url) throw new Error('empty');
    const isGif = /\.gif($|\?)/i.test(url);
    return await ctx.sock.sendMessage(ctx.jid,
      isGif ? { video: { url }, gifPlayback: true, caption, mentions } : { image: { url }, caption, mentions },
      { quoted: ctx.msg });
  } catch {
    try {
      const data = await fetchJson(`https://api.waifu.pics/sfw/${type}`, {}, 8000);
      if (!data?.url) throw new Error('empty');
      return await sendImageUrl(ctx, data.url, caption);
    } catch {
      return ctx.reply(caption, { mentions });
    }
  }
}

const reactions = [
  'shinobu', 'megumin', 'bully', 'cuddle', 'cry', 'hug', 'awoo', 'kiss',
  'lick', 'pat', 'smug', 'bonk', 'yeet', 'blush', 'smile', 'wave',
  'highfive', 'handhold', 'nom', 'bite', 'glomp', 'slap', 'kill', 'happy',
  'wink', 'poke', 'dance', 'cringe', 'facepalm', 'husbando', 'kitsune',
];

const animeQuotes = [
  '"Hard work is worthless for those that do not believe in themselves." — Naruto Uzumaki 🍥',
  '"Those who forgive themselves, and are able to accept their true nature... they are the strong ones." — Itachi Uchiha 🐦‍⬛',
  '"If you do not like your destiny, do not accept it. Instead, have the courage to change it." — Naruto Uzumaki 🍥',
  '"People live their lives bound by what they accept as correct and true." — Itachi Uchiha 🐦‍⬛',
  '"A person grows up when they are able to overcome hardships." — Jiraiya 🐸',
  '"In the ninja world, those who break the rules are scum, but those who abandon their friends are worse than scum." — Kakashi Hatake ⚡',
];

const animals = {
  fox: '🦊', panda: '🐼', bird: '🐦', koala: '🐨', raccoon: '🦝',
  kangaroo: '🦘', whale: '🐳', lion: '🦁', tiger: '🐯', elephant: '🐘',
  monkey: '🐵', rabbit: '🐰', frog: '🐸', penguin: '🐧',
};
// some-random-api supports these animal endpoints directly
const sraAnimals = new Set(['fox', 'panda', 'bird', 'koala', 'raccoon', 'kangaroo']);

async function animal(ctx, type) {
  const caption = `${animals[type]} Random ${type} for you!`;
  if (sraAnimals.has(type)) {
    try {
      const data = await fetchJson(`https://some-random-api.com/animal/${type}`, {}, 8000);
      if (data?.image) return sendImageUrl(ctx, data.image, data.fact ? `${caption}\n🧠 ${data.fact}` : caption);
    } catch { /* fall through */ }
  }
  return sendImageUrl(ctx, `https://loremflickr.com/800/600/${type}`, caption);
}

export default [
  ...reactions.map((name) =>
    cmd(name, [], 'ANIME', `Anime ${name} reaction`, async (ctx) => reaction(ctx, name))),
  cmd('animequote', ['aquote'], 'ANIME', 'Anime legend quote', async (ctx) => ctx.reply(pick(animeQuotes))),

  ...Object.keys(animals).map((name) =>
    cmd(name, [], 'ANIMALS', `Random ${name} picture`, async (ctx) => animal(ctx, name))),
];
