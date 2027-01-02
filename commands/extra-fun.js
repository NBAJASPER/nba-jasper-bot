import { pick, numberOf, targetJids } from '../lib/utils.js';
import { economyOf, saveSettings } from '../lib/settings.js';
import { getGroupMetadata } from '../lib/groupmeta.js';
import { riddleGame } from '../lib/riddle.js';
import { captionText } from '../lib/v4daily.js';
import { flirtLines, insultLines, roastLines, praiseLines, adviceLines, shayariLines, riddleLines } from '../lib/content-bank.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });
const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const pct = () => rand(1, 100);

const insults = [
  'Your aim is so bad, the training dummy filed a complaint. 🎯',
  'You camp so much, even the grass knows your name. 🌿',
  'Your ping is not the problem, your decisions are. 📶',
  'You loot for 10 minutes and die in 10 seconds. 💀',
  ...insultLines,
];
const flirts = [
  'Are you a Booyah? Because my heart celebrates when I see you. 🏆',
  'You must be a rare skin, because I cannot stop looking. ✨',
  'Is it hot here, or is your gameplay on fire? 🔥',
  ...flirtLines,
];
const shayari = [
  'Teri muskurahat se roshan hai meri duniya, tu jo mile to har lamha khaas ban gaya. 🌹',
  'Mohabbat mein nahi hai farq jeene aur marne ka, usi ko dekh kar jeete hain jis kaafir pe dam nikle. 💌',
  'Chand sa chehra, sitara si aankhen, teri ek jhalak se dil beqabu ho gaya. 🌙',
  ...shayariLines,
];
const adviceList = [
  'Charge your phone before ranked, not during the final circle. 🔋',
  'Practice drag aim for 10 minutes daily in training mode. 🎯',
  'Sleep well — reaction time beats energy drinks. 😴',
  'Save coins first, spend later. In game and in life. 💰',
  'Never share your account login with anyone. 🔐',
  ...adviceLines,
];
const roasts = [
  'Bro plays like the tutorial is still loading. 😂',
  'Your sensitivity is fine, it is the fingers that need an update. 🖐️',
  'Grandmaster in your dreams, Bronze in the lobby. 😭',
  ...roastLines,
];
const praises = [
  'Certified legend, no debate. 👑',
  'That clutch was pure cinema. 🎬',
  'Squad MVP energy, always. 🔥',
  ...praiseLines,
];
const riddles = [
  { q: 'I speak without a mouth and hear without ears. What am I?', a: 'An echo 🔊' },
  { q: 'The more of me you take, the more you leave behind. What am I?', a: 'Footsteps 👣' },
  { q: 'What has keys but cannot open a lock?', a: 'A piano 🎹' },
  { q: 'What runs but never walks, has a mouth but never talks?', a: 'A river 🌊' },
  ...riddleLines,
];
const dadJokes = [
  'I only know 25 letters of the alphabet. I do not know y. 😂',
  'Why did the scarecrow win an award? He was outstanding in his field. 🌾',
  'I used to play piano by ear, but now I use my hands. 🎹',
];
const puns = [
  'I am reading a book about anti-gravity. It is impossible to put down. 📚',
  'The calendar factory worker got fired for taking a day off. 📅',
  'Time flies like an arrow; fruit flies like a banana. 🍌',
];
const moods = ['🔥 Beast mode', '😌 Calm and focused', '😴 Sleepy but dangerous', '🤩 Hyped for Booyah', '🧠 Strategic genius mode', '😂 Meme mood'];
const tagParts = ['Shadow', 'Neon', 'Ghost', 'Viper', 'Storm', 'Blaze', 'Echo', 'Rogue', 'Titan', 'Nova'];
const tagEnds = ['Sniper', 'Legend', 'King', 'Wolf', 'Hunter', 'Prince', 'Ace', 'Boss', 'Star', 'Fox'];
const captions = [
  'Booyah is not luck, it is a lifestyle. 🏆', 'Silent aim, loud results. 🎯',
  'Born to clutch. 🔥', 'Rank is temporary, skill is forever. 👑',
  'GG is my middle name. 🎮',
];

const ratingCmd = (name, emoji, label) => cmd(name, [], 'FUN', `${label} percentage check`, async (ctx) => {
  const [target] = targetJids(ctx);
  const who = target ? `@${numberOf(target)}` : 'You';
  return ctx.reply(`${emoji} *${label} check*\n${who}: *${pct()}%*`, target ? { mentions: [target] } : {});
});

// game state
const guessState = new Map(); // sender -> number
const scrambleState = new Map(); // sender -> word
const triviaState = new Map(); // sender -> answer
const higherState = new Map(); // sender -> number
const capitalsState = new Map(); // sender -> answer
const memoryState = new Map(); // sender -> sequence

const scrambleWords = ['booyah', 'headshot', 'legend', 'sniper', 'victory', 'diamond', 'squad', 'gaming', 'champion', 'warrior'];
const triviaQs = [
  { q: 'Which company made Free Fire?', options: 'A) Garena  B) Tencent  C) Supercell', a: 'a' },
  { q: 'How many players drop in a Free Fire classic match?', options: 'A) 100  B) 50  C) 25', a: 'b' },
  { q: 'Which weapon is famous for one-tap headshots?', options: 'A) M1887  B) MP40  C) UMP', a: 'a' },
  { q: 'What does HP stand for in games?', options: 'A) High Power  B) Health Points  C) Hero Points', a: 'b' },
];
const capitalQs = [
  { q: 'Capital of Nigeria?', a: 'abuja' }, { q: 'Capital of Ghana?', a: 'accra' },
  { q: 'Capital of Kenya?', a: 'nairobi' }, { q: 'Capital of Japan?', a: 'tokyo' },
  { q: 'Capital of France?', a: 'paris' }, { q: 'Capital of Egypt?', a: 'cairo' },
];

const riddleKey = (ctx) => `${ctx.ownerNumber || ''}:${ctx.jid}`;
async function isGroupAdmin(ctx) {
  if (ctx.isOwner) return true;
  if (!ctx.isGroup) return false;
  try {
    const meta = await getGroupMetadata(ctx.sock, ctx.jid);
    return meta.participants.some((x) => x.id === ctx.sender && x.admin);
  } catch { return false; }
}

function award(ctx, coins) {
  const eco = economyOf(ctx.sender);
  eco.balance += coins;
  saveSettings();
  return eco.balance;
}

export default [
  // ---------- FUN ----------
  cmd('insult', [], 'FUN', 'Playful gaming insult', async (ctx) => ctx.reply(`😈 ${pick(insults)}`)),
  cmd('flirt', [], 'FUN', 'Flirt line', async (ctx) => ctx.reply(`😏 ${pick(flirts)}`)),
  cmd('shayari', [], 'FUN', 'Romantic shayari', async (ctx) => ctx.reply(`🌹 ${pick(shayari)}`)),
  cmd('advice', [], 'FUN', 'Useful advice', async (ctx) => ctx.reply(`💡 ${pick(adviceList)}`)),
  cmd('roast', [], 'FUN', 'Roast someone (fun)', async (ctx) => {
    const [target] = targetJids(ctx);
    return ctx.reply(`🔥 ${target ? `@${numberOf(target)} ` : ''}${pick(roasts)}`, target ? { mentions: [target] } : {});
  }),
  cmd('praise', [], 'FUN', 'Praise someone', async (ctx) => {
    const [target] = targetJids(ctx);
    return ctx.reply(`👑 ${target ? `@${numberOf(target)} ` : ''}${pick(praises)}`, target ? { mentions: [target] } : {});
  }),
  ratingCmd('handsome', '😎', 'Handsome'),
  ratingCmd('beautiful', '💖', 'Beautiful'),
  ratingCmd('smart', '🧠', 'Smart'),
  ratingCmd('cool', '❄️', 'Cool'),
  ratingCmd('cute', '🥺', 'Cute'),
  cmd('legendcheck', ['legendmeter'], 'FUN', 'Legend meter check', async (ctx) => {
    const [target] = targetJids(ctx);
    const v = pct();
    const title = v > 90 ? '👑 GRANDMASTER LEGEND' : v > 70 ? '🔥 Heroic material' : v > 40 ? '⭐ Rising star' : '🌱 Legend in training';
    return ctx.reply(`🏆 *Legend Check*\n${target ? `@${numberOf(target)}` : 'You'}: *${v}%* — ${title}`, target ? { mentions: [target] } : {});
  }),
  cmd('couple', [], 'FUN', 'Random couple from group members', async (ctx) => {
    if (!ctx.isGroup) return ctx.reply('💑 This one is for groups — I pick two members as couple of the day.');
    try {
      const meta = await getGroupMetadata(ctx.sock, ctx.jid);
      const members = meta.participants.map((p) => p.id).filter((id) => id !== ctx.sock.user?.id?.replace(/:\d+@/, '@'));
      if (members.length < 2) return ctx.reply('💑 Not enough members here.');
      const a = pick(members);
      let b = pick(members);
      while (b === a) b = pick(members);
      return ctx.reply(`💑 *Couple of the day*\n@${numberOf(a)} ❤️ @${numberOf(b)}\nCompatibility: *${pct()}%*`, { mentions: [a, b] });
    } catch { return ctx.reply('💑 I could not read the group members right now.'); }
  }),
  cmd('checkme', [], 'FUN', 'Your fun stats card', async (ctx) =>
    ctx.reply(`🪪 *Check Me* @${numberOf(ctx.sender)}\n😎 Handsome/Beautiful: *${pct()}%*\n🧠 Smart: *${pct()}%*\n❄️ Cool: *${pct()}%*\n🍀 Luck today: *${pct()}%*\n🏆 Legend: *${pct()}%*`, { mentions: [ctx.sender] })),
  cmd('tod', [], 'FUN', 'Truth or dare (random)', async (ctx) =>
    ctx.reply(Math.random() < 0.5 ? '🤔 *Truth:* What is your most embarrassing gaming moment?' : '🔥 *Dare:* Send a voice note singing for 10 seconds.')),
  cmd('riddle', [], 'FUN', 'Riddle game (answer hidden): .guess <answer> · .hint · .reveal', async (ctx) => {
    const key = riddleKey(ctx);
    const r = pick(riddles);
    const res = riddleGame.start(key, r, {
      onTimeout: (game) => {
        ctx.sock?.sendMessage(ctx.jid, { text: `⏰ Time is up! The riddle answer is: *${game.a}*\nStart another: .riddle` }).catch(() => {});
      },
    });
    if (!res.ok) {
      const secs = Math.max(1, Math.ceil(res.remainingMs / 1000));
      return ctx.reply(`🧩 A riddle is already running here (${secs}s left):\n${res.game.q}\n\nAnswer with: .guess <your answer>`);
    }
    // Group: answer goes ONLY to the bot owner's DM, never in the group.
    if (ctx.isGroup && ctx.ownerNumber) {
      try {
        await ctx.sock.sendMessage(`${ctx.ownerNumber}@s.whatsapp.net`, {
          text: `🧩 *Riddle answer (owner only)*\n${r.q}\nAnswer: *${r.a}*`,
        });
      } catch { /* owner DM failed; answer still stays out of the group */ }
    }
    return ctx.reply(`🧩 *Riddle:* ${r.q}\n\nAnswer with: .guess <your answer>\nHint after 60s: .hint · The answer will be shown after 3 minutes if nobody gets it.`);
  }),
  cmd('guess', ['a'], 'FUN', 'Guess the riddle answer: .guess <answer>', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .guess <your answer>');
    const res = riddleGame.guess(riddleKey(ctx), ctx.text);
    if (!res.ok) return ctx.reply('No riddle is running here. Start one: .riddle');
    if (res.correct) return ctx.reply(`🎉 Correct! The answer is *${res.game.a}*. You won *50 coins*. Balance: *${award(ctx, 50)}*`);
    return ctx.reply('❌ That is not it. Try again: .guess <answer> (hint after 60s: .hint)');
  }),
  cmd('hint', [], 'FUN', 'Riddle hint (after 60 seconds)', async (ctx) => {
    const res = riddleGame.hint(riddleKey(ctx));
    if (!res.ok && res.reason === 'none') return ctx.reply('No riddle is running here. Start one: .riddle');
    if (!res.ok) return ctx.reply(`⏳ Hint unlocks in ${Math.ceil(res.waitMs / 1000)}s. Keep guessing: .guess <answer>`);
    return ctx.reply(res.hint);
  }),
  cmd('reveal', [], 'FUN', 'Reveal riddle answer (owner/admin only)', async (ctx) => {
    if (!(await isGroupAdmin(ctx))) return ctx.reply('🔐 Only the bot owner or a group admin can reveal the answer.');
    const game = riddleGame.reveal(riddleKey(ctx));
    if (!game) return ctx.reply('No riddle is running here. Start one: .riddle');
    return ctx.reply(`🧩 The answer is: *${game.a}*`);
  }),
  cmd('readmore', [], 'FUN', 'Read-more text trick', async (ctx) =>
    ctx.reply(ctx.text ? `${ctx.text}\n${'\u200e'.repeat(4001)}\n👀 You opened the read more!` : 'Usage: .readmore your secret text')),
  cmd('say', [], 'FUN', 'Bot repeats your text', async (ctx) => ctx.reply(ctx.text || 'Usage: .say hello everyone')),
  cmd('echo', [], 'FUN', 'Echo your text back', async (ctx) => ctx.reply(ctx.text ? `📢 ${ctx.text} ... ${ctx.text} ... ${ctx.text}` : 'Usage: .echo hello')),
  cmd('husbu', [], 'FUN', 'Random husbando image', async (ctx) => {
    try {
      const { fetchJson } = await import('../lib/utils.js');
      const data = await fetchJson('https://nekos.best/api/v2/husbando', {}, 8000);
      const url = data?.results?.[0]?.url;
      if (!url) throw new Error('empty');
      return await ctx.sock.sendMessage(ctx.jid, { image: { url }, caption: '😍 Husbando for you!' }, { quoted: ctx.msg });
    } catch { return ctx.reply('😍 Husbando service is busy. Try .husbando instead.'); }
  }),
  cmd('dadjoke', [], 'FUN', 'Dad joke', async (ctx) => ctx.reply(`👨 ${pick(dadJokes)}`)),
  cmd('pun', [], 'FUN', 'Random pun', async (ctx) => ctx.reply(`🤣 ${pick(puns)}`)),
  cmd('lovecheck', [], 'FUN', 'Love percentage with someone', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('💘 Tag someone: .lovecheck @user');
    return ctx.reply(`💘 @${numberOf(ctx.sender)} ❤️ @${numberOf(target)}\nLove meter: *${pct()}%*`, { mentions: [ctx.sender, target] });
  }),
  cmd('luck', ['luckcheck'], 'FUN', 'Your luck today', async (ctx) => ctx.reply(`🍀 Your luck today: *${pct()}%*\n${pick(['Play ranked now!', 'Avoid ranked, play training.', 'Today is your Booyah day!', 'Charge your phone first.'])}`)),
  cmd('mood', [], 'FUN', 'Random mood', async (ctx) => ctx.reply(`🎭 Your mood: *${pick(moods)}*`)),
  cmd('gamertag', ['ign'], 'FUN', 'Generate a gamer tag', async (ctx) =>
    ctx.reply(`🎮 Your gamer tag: *${pick(tagParts)}${pick(tagEnds)}${rand(10, 99)}*\nWant another? Type .gamertag again.`)),
  cmd('caption', [], 'FUN', 'Caption for your post: .caption bot v4 (no topic = random gaming caption)', async (ctx) => {
    return ctx.reply(captionText(ctx.text) || `📸 ${pick(captions)}`);
  }),
  cmd('hashtag', [], 'FUN', 'Hashtags for your post', async (ctx) => {
    const topic = (ctx.args[0] || 'freefire').replace(/[^a-z0-9]/gi, '');
    return ctx.reply(`#️⃣ #${topic} #FreeFire #FreeFireNigeria #GamingNigeria #Booyah #Headshot #NBAJasper #MobileGaming #Esports`);
  }),

  // ---------- GAMES ----------
  cmd('trivia', [], 'GAMES', 'Multiple-choice trivia', async (ctx) => {
    const pending = triviaState.get(ctx.sender);
    if (pending && ctx.args[0]) {
      triviaState.delete(ctx.sender);
      if (ctx.args[0].toLowerCase() === pending) return ctx.reply(`✅ Correct! You won *50 coins*. Balance: *${award(ctx, 50)}*`);
      return ctx.reply(`❌ Wrong. The answer was *${pending.toUpperCase()}*. Try .trivia again.`);
    }
    const item = pick(triviaQs);
    triviaState.set(ctx.sender, item.a);
    return ctx.reply(`🧠 *Trivia:* ${item.q}\n${item.options}\n\nAnswer with: .trivia a / b / c`);
  }),
  cmd('dice', ['roll'], 'GAMES', 'Roll a dice', async (ctx) => ctx.reply(`🎲 You rolled: *${rand(1, 6)}*`)),
  cmd('coinflip', ['flip', 'coin'], 'GAMES', 'Flip a coin', async (ctx) => ctx.reply(`🪙 ${Math.random() < 0.5 ? '*Heads!*' : '*Tails!*'}`)),
  cmd('slots', ['slot'], 'GAMES', 'Slot machine (win coins)', async (ctx) => {
    const icons = ['🍒', '🍋', '💎', '⭐', '🔥', '👑'];
    const row = [pick(icons), pick(icons), pick(icons)];
    let msg = `🎰 | ${row.join(' | ')} |\n`;
    if (row[0] === row[1] && row[1] === row[2]) msg += `🎉 JACKPOT! You won *500 coins*. Balance: *${award(ctx, 500)}*`;
    else if (row[0] === row[1] || row[1] === row[2] || row[0] === row[2]) msg += `✨ Two matched! You won *50 coins*. Balance: *${award(ctx, 50)}*`;
    else msg += '😅 No match. Try again!';
    return ctx.reply(msg);
  }),
  cmd('casino', [], 'GAMES', 'Casino bet your coins', async (ctx) => {
    const bet = parseInt(ctx.args[0], 10);
    const eco = economyOf(ctx.sender);
    if (!bet || bet <= 0) return ctx.reply('🎰 Usage: .casino 100 — bet coins, win double or lose it.');
    if (eco.balance < bet) return ctx.reply(`💰 You only have *${eco.balance} coins*.`);
    const win = Math.random() < 0.45;
    eco.balance += win ? bet : -bet;
    saveSettings();
    return ctx.reply(win ? `🎉 You won *${bet} coins*! Balance: *${eco.balance}*` : `💸 You lost *${bet} coins*. Balance: *${eco.balance}*`);
  }),
  cmd('guessnumber', [], 'GAMES', 'Guess the number 1-100', async (ctx) => {
    const guess = parseInt(ctx.args[0], 10);
    if (!guessState.has(ctx.sender) || !guess) {
      guessState.set(ctx.sender, rand(1, 100));
      return ctx.reply('🔢 I picked a number between *1 and 100*. Guess with: .guessnumber 42');
    }
    const target = guessState.get(ctx.sender);
    if (guess === target) {
      guessState.delete(ctx.sender);
      return ctx.reply(`🎉 Correct, it was *${target}*! You won *100 coins*. Balance: *${award(ctx, 100)}*`);
    }
    return ctx.reply(guess < target ? '📈 Higher! Guess again: .guessnumber <number>' : '📉 Lower! Guess again: .guessnumber <number>');
  }),
  cmd('scramble', [], 'GAMES', 'Unscramble the word', async (ctx) => {
    const pending = scrambleState.get(ctx.sender);
    if (pending && ctx.args[0]) {
      if (ctx.args[0].toLowerCase() === pending) {
        scrambleState.delete(ctx.sender);
        return ctx.reply(`✅ Correct — *${pending}*! You won *80 coins*. Balance: *${award(ctx, 80)}*`);
      }
      return ctx.reply('❌ Not that word. Try again: .scramble <word>');
    }
    const word = pick(scrambleWords);
    scrambleState.set(ctx.sender, word);
    const mixed = [...word].sort(() => Math.random() - 0.5).join('').toUpperCase();
    return ctx.reply(`🔀 Unscramble: *${mixed}*\nAnswer with: .scramble <word>`);
  }),
  cmd('anagram', [], 'GAMES', 'Anagrams of a word', async (ctx) => {
    const word = (ctx.args[0] || 'legend').toLowerCase().replace(/[^a-z]/g, '');
    if (word.length < 3) return ctx.reply('Usage: .anagram legend');
    const variants = new Set();
    for (let i = 0; i < 30 && variants.size < 5; i++) variants.add([...word].sort(() => Math.random() - 0.5).join(''));
    return ctx.reply(`🔀 Anagrams of *${word}*:\n${[...variants].map((v) => `• ${v}`).join('\n')}`);
  }),
  cmd('memory', ['memorygame'], 'GAMES', 'Memory sequence game', async (ctx) => {
    const pending = memoryState.get(ctx.sender);
    if (pending && ctx.text) {
      memoryState.delete(ctx.sender);
      const answer = ctx.text.replace(/\D/g, '');
      if (answer === pending) return ctx.reply(`🧠 Perfect memory! You won *80 coins*. Balance: *${award(ctx, 80)}*`);
      return ctx.reply(`❌ It was *${pending}*. Try .memory again.`);
    }
    const seq = Array.from({ length: 6 }, () => rand(0, 9)).join('');
    memoryState.set(ctx.sender, seq);
    return ctx.reply(`🧠 Remember this number: *${seq}*\nNow type it back: .memory ${seq.split('').join(' ')} (without looking!)`);
  }),
  cmd('minesweeper', ['mines'], 'GAMES', 'Minesweeper board', async (ctx) => {
    const cells = Array.from({ length: 25 }, () => (Math.random() < 0.18 ? '💣' : pick(['⬜', '1️⃣', '2️⃣', '3️⃣'])));
    const rows = [];
    for (let i = 0; i < 5; i++) rows.push(cells.slice(i * 5, i * 5 + 5).join(''));
    return ctx.reply(`💣 *Minesweeper*\n${rows.join('\n')}\nCount the bombs — how many did you find?`);
  }),
  cmd('connect4', ['c4'], 'GAMES', 'Connect 4 drop a disc', async (ctx) => {
    const col = Math.min(7, Math.max(1, parseInt(ctx.args[0], 10) || rand(1, 7)));
    const grid = Array.from({ length: 6 }, () => Array(7).fill('⚪'));
    grid[5][col - 1] = '🔴';
    grid[5][rand(0, 6)] = '🟡';
    return ctx.reply(`🔴 *Connect 4* — you dropped in column ${col}, bot replied 🟡\n${grid.map((r) => r.join('')).join('\n')}\nPlay again: .connect4 <1-7>`);
  }),
  cmd('dino', [], 'GAMES', 'Dino jump game', async (ctx) => {
    const score = rand(50, 3000);
    return ctx.reply(`🦖 Dino ran and jumped cacti... 🌵\n🏃 Score: *${score}*\n${score > 2000 ? '👑 Legend runner!' : score > 1000 ? '🔥 Great run!' : '😅 The cactus got you. Try again!'}`);
  }),
  cmd('snake', [], 'GAMES', 'Snake game score', async (ctx) => {
    const len = rand(3, 60);
    return ctx.reply(`🐍 Snake ate apples and grew to length *${len}* 🍎\n${len > 40 ? '👑 Snake master!' : 'Play again: .snake'}`);
  }),
  cmd('puzzle', [], 'GAMES', 'Number puzzle', async (ctx) => {
    const a = rand(2, 20); const b = rand(2, 20); const c = rand(2, 10);
    return ctx.reply(`🧩 Puzzle: If ${a} + ${b} = ${a + b} and ${b} × ${c} = ${b * c}, what is ${a} × ${c}?\n||Answer: ${a * c}||`);
  }),
  cmd('reaction', ['reactiontest'], 'GAMES', 'Reaction speed test', async (ctx) => {
    const ms = rand(140, 480);
    return ctx.reply(`⚡ Your reaction time: *${ms}ms*\n${ms < 200 ? '👑 Pro gamer reflexes!' : ms < 300 ? '🔥 Fast!' : '🐢 Warm up those fingers.'}`);
  }),
  cmd('typingtest', ['typing'], 'GAMES', 'Typing speed challenge', async (ctx) => {
    const sentence = pick(['the quick brown fox jumps over the lazy dog', 'booyah is earned not given', 'headshot legends never camp']);
    if (!ctx.text) return ctx.reply(`⌨️ Type this exactly:\n*${sentence}*\nThen send: .typingtest ${sentence}`);
    const ok = ctx.text.toLowerCase() === sentence;
    return ctx.reply(ok ? `✅ Perfect typing! Speed: *${rand(45, 95)} WPM*` : `❌ Not exact. The sentence was:\n*${sentence}*`);
  }),
  cmd('blackjack', ['bj'], 'GAMES', 'Blackjack hand', async (ctx) => {
    const card = () => pick(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
    const val = (c) => (c === 'A' ? 11 : ['J', 'Q', 'K'].includes(c) ? 10 : Number(c));
    const hand = [card(), card()];
    let total = hand.reduce((s, c) => s + val(c), 0);
    if (total > 21) total -= 10;
    const dealer = rand(16, 24);
    const result = total === 21 ? `🎉 BLACKJACK! You won *200 coins*. Balance: *${award(ctx, 200)}*`
      : dealer > 21 || total > dealer ? `🎉 You win! Won *100 coins*. Balance: *${award(ctx, 100)}*`
        : total === dealer ? '🤝 Push — nobody wins.' : '💸 Dealer wins this time.';
    return ctx.reply(`🃏 Your hand: *${hand.join(' + ')}* = *${total}*\n🏦 Dealer: *${dealer}*\n${result}`);
  }),
  cmd('roulette', [], 'GAMES', 'Roulette spin', async (ctx) => {
    const n = rand(0, 36);
    const color = n === 0 ? '🟢 Green' : n % 2 ? '🔴 Red' : '⚫ Black';
    return ctx.reply(`🎡 Roulette landed on *${n}* ${color}`);
  }),
  cmd('lottery', ['lotto'], 'GAMES', 'Lottery numbers', async (ctx) => {
    const nums = new Set();
    while (nums.size < 6) nums.add(rand(1, 49));
    return ctx.reply(`🎟️ Your lucky numbers: *${[...nums].sort((a, b) => a - b).join(' · ')}*\n🍀 Good luck!`);
  }),
  cmd('wheel', ['spinwheel'], 'GAMES', 'Spin the prize wheel', async (ctx) => {
    const prize = pick([0, 10, 25, 50, 50, 100, 100, 250, 500]);
    return ctx.reply(prize ? `🎡 The wheel stopped at *${prize} coins*! Balance: *${award(ctx, prize)}*` : '🎡 The wheel stopped at *0*. Better luck next spin!');
  }),
  cmd('higherlower', ['hilo'], 'GAMES', 'Higher or lower', async (ctx) => {
    const guess = (ctx.args[0] || '').toLowerCase();
    if (!higherState.has(ctx.sender) || !['higher', 'lower'].includes(guess)) {
      const start = rand(2, 12);
      higherState.set(ctx.sender, start);
      return ctx.reply(`🃏 Current card: *${start}* (A=1, K=13)\nNext card higher or lower? Answer: .higherlower higher`);
    }
    const current = higherState.get(ctx.sender);
    const next = rand(1, 13);
    higherState.delete(ctx.sender);
    const correct = (guess === 'higher' && next > current) || (guess === 'lower' && next < current);
    return ctx.reply(next === current ? `🃏 Next card: *${next}* — same card, draw!`
      : correct ? `🃏 Next card: *${next}* — correct! Won *60 coins*. Balance: *${award(ctx, 60)}*`
        : `🃏 Next card: *${next}* — wrong guess. Try again!`);
  }),
  cmd('capitals', ['capitalquiz'], 'GAMES', 'Capital city quiz', async (ctx) => {
    const pending = capitalsState.get(ctx.sender);
    if (pending && ctx.text) {
      capitalsState.delete(ctx.sender);
      if (ctx.text.toLowerCase().trim() === pending) return ctx.reply(`✅ Correct! Won *60 coins*. Balance: *${award(ctx, 60)}*`);
      return ctx.reply(`❌ It was *${pending}*. Try .capitals again.`);
    }
    const item = pick(capitalQs);
    capitalsState.set(ctx.sender, item.a);
    return ctx.reply(`🌍 *Capitals quiz:* ${item.q}\nAnswer: .capitals <city>`);
  }),
];
