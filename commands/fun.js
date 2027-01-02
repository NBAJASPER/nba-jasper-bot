import { pick, fetchJson, numberOf, targetJids } from '../lib/utils.js';
import { truths, dares, compliments, pickups, quiz, wouldYouRather, neverHaveIEver, characters, hangmanWords } from '../lib/fun.js';
import { saveSettings } from '../lib/settings.js';
import { startToast, stopToast, optOutToast, optInToast } from '../lib/toast.js';

const cmd = (name, aliases, category, desc, run) => ({ name, aliases, category, desc, run });

// small in-memory game state
const quizState = new Map(); // jid -> answer
const tttState = new Map(); // jid -> board array
const hangmanState = new Map(); // jid -> { word, guessed:Set, wrong }
const mathState = new Map(); // jid -> answer

async function sendImage(ctx, url, caption) {
  try {
    return await ctx.sock.sendMessage(ctx.jid, { image: { url }, caption }, { quoted: ctx.msg });
  } catch {
    return ctx.reply(`${caption}\n${url}`);
  }
}

function tttBoard(b) {
  const cell = (i) => b[i] || String(i + 1);
  return `${cell(0)} | ${cell(1)} | ${cell(2)}\n--+---+--\n${cell(3)} | ${cell(4)} | ${cell(5)}\n--+---+--\n${cell(6)} | ${cell(7)} | ${cell(8)}`;
}
function tttWinner(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, c, d] of lines) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.every(Boolean) ? 'draw' : null;
}

export default [
  cmd('truth', [], 'FUN', 'Truth question', async (ctx) => ctx.reply(`🤔 *Truth:* ${pick(truths)}`)),
  cmd('dare', [], 'FUN', 'Dare challenge', async (ctx) => ctx.reply(`🔥 *Dare:* ${pick(dares)}`)),
  cmd('compliment', [], 'FUN', 'Sweet compliment', async (ctx) => ctx.reply(`✨ ${pick(compliments)}`)),
  cmd('pickup', ['pickupline'], 'FUN', 'Pickup line', async (ctx) => ctx.reply(`😏 ${pick(pickups)}`)),
  cmd('rps', [], 'GAMES', 'Rock paper scissors', async (ctx) => {
    const choices = ['rock', 'paper', 'scissors'];
    const user = (ctx.args[0] || '').toLowerCase();
    if (!choices.includes(user)) return ctx.reply('✊✋✌️ Play: .rps rock / .rps paper / .rps scissors');
    const bot = pick(choices);
    const win = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const result = user === bot ? 'It is a draw! 🤝' : win[user] === bot ? 'You win! 🎉' : 'The bot wins! 🤖';
    return ctx.reply(`You: *${user}* · Bot: *${bot}*\n${result}`);
  }),
  cmd('quiz', [], 'GAMES', 'Quiz question', async (ctx) => {
    if (ctx.text && quizState.has(ctx.jid)) {
      const ans = quizState.get(ctx.jid);
      quizState.delete(ctx.jid);
      return ctx.reply(ctx.text.toLowerCase().includes(ans) ? '✅ Correct! Well done 🔥' : `❌ That is not correct. The answer is: *${ans}*`);
    }
    const item = pick(quiz);
    quizState.set(ctx.jid, item.a);
    return ctx.reply(`🧠 *Quiz:* ${item.q}\nReply: .quiz <your answer>`);
  }),
  cmd('tictactoe', ['ttt'], 'GAMES', 'Tic-tac-toe against the bot', async (ctx) => {
    const arg = (ctx.args[0] || '').toLowerCase();
    if (arg === 'start' || !tttState.has(ctx.jid)) {
      tttState.set(ctx.jid, Array(9).fill(''));
      return ctx.reply(`❌⭕ *Tic-Tac-Toe* — you are X, the bot is O.\nPlay a number from 1-9: .ttt 5\n\n${tttBoard(tttState.get(ctx.jid))}`);
    }
    const pos = parseInt(arg, 10) - 1;
    const board = tttState.get(ctx.jid);
    if (!(pos >= 0 && pos < 9) || board[pos]) return ctx.reply(`Pick an empty number from 1-9.\n\n${tttBoard(board)}`);
    board[pos] = 'X';
    let winner = tttWinner(board);
    if (!winner) {
      const empty = board.map((v, i) => (v ? null : i)).filter((v) => v !== null);
      board[pick(empty)] = 'O';
      winner = tttWinner(board);
    }
    if (winner) tttState.delete(ctx.jid);
    const msg = winner === 'X' ? '🎉 You win!' : winner === 'O' ? '🤖 The bot wins!' : winner === 'draw' ? '🤝 Draw!' : 'Your turn: .ttt <1-9>';
    return ctx.reply(`${tttBoard(board)}\n\n${msg}`);
  }),
  cmd('cat', [], 'ANIMALS', 'Random cat picture', async (ctx) => {
    try {
      const data = await fetchJson('https://api.thecatapi.com/v1/images/search');
      return sendImage(ctx, data[0].url, '🐱 Meow!');
    } catch { return ctx.reply('🐱 The cat service is not responding right now. Try again.'); }
  }),
  cmd('dog', [], 'ANIMALS', 'Random dog picture', async (ctx) => {
    try {
      const data = await fetchJson('https://dog.ceo/api/breeds/image/random');
      return sendImage(ctx, data.message, '🐶 Woof!');
    } catch { return ctx.reply('🐶 The dog service is not responding right now. Try again.'); }
  }),
  cmd('waifu', [], 'ANIME', 'Random waifu image', async (ctx) => {
    try {
      const data = await fetchJson('https://api.waifu.pics/sfw/waifu');
      return sendImage(ctx, data.url, '🌸 Waifu');
    } catch { return ctx.reply('🌸 The image service is not responding right now. Try again.'); }
  }),
  cmd('neko', [], 'ANIME', 'Random neko image', async (ctx) => {
    try {
      const data = await fetchJson('https://api.waifu.pics/sfw/neko');
      return sendImage(ctx, data.url, '🐾 Neko');
    } catch { return ctx.reply('🐾 The image service is not responding right now. Try again.'); }
  }),
  cmd('balance', ['bal', 'wallet'], 'ECONOMY', 'Check coin balance', async (ctx) => {
    const eco = ctx.settings.economy[ctx.sender] ||= { balance: 0, lastDaily: 0 };
    return ctx.reply(`💰 Balance: *${eco.balance} coins*\nClaim daily: .daily`);
  }),
  cmd('daily', [], 'ECONOMY', 'Daily coins: .daily safe / risky / quiz', async (ctx) => {
    const eco = ctx.settings.economy[ctx.sender] ||= { balance: 0, lastDaily: 0 };
    eco.balance ||= 0;
    const now = Date.now();
    const choice = (ctx.args[0] || '').toLowerCase();
    // Answering yesterday's/today's quiz choice.
    if (eco.dailyQuiz && now - eco.dailyQuiz.at < 3600000 && choice && !['safe', 'risky', 'quiz'].includes(choice)) {
      const correct = ctx.text.toLowerCase().includes(eco.dailyQuiz.a);
      const prize = correct ? 180 : 50;
      delete eco.dailyQuiz;
      eco.balance += prize;
      saveSettings();
      return ctx.reply(correct
        ? `✅ Correct! Daily quiz paid *180 coins*. Balance: *${eco.balance} coins*`
        : `❌ Not correct. Daily still paid *50 coins*. Balance: *${eco.balance} coins*`);
    }
    if (now - (eco.lastDaily || 0) < 86400000) return ctx.reply('⏳ You have already claimed today. Come back tomorrow.');
    if (!['safe', 'risky', 'quiz'].includes(choice)) {
      return ctx.reply('🎁 *Daily coins — choose one:*\n• .daily safe — sure *100 coins*\n• .daily risky — *0 to 250 coins*, luck decides\n• .daily quiz — answer one question: *180 coins* correct, *50* wrong');
    }
    eco.lastDaily = now;
    if (choice === 'safe') {
      eco.balance += 100;
      saveSettings();
      return ctx.reply(`🎁 Safe daily: *+100 coins*. Balance: *${eco.balance} coins*`);
    }
    if (choice === 'risky') {
      const prize = Math.random() < 0.35 ? 0 : 50 + Math.floor(Math.random() * 201);
      eco.balance += prize;
      saveSettings();
      return ctx.reply(prize
        ? `🎲 Risky daily paid *${prize} coins*. Balance: *${eco.balance} coins*`
        : `🎲 Risky daily paid *0 coins* today. Balance: *${eco.balance} coins*`);
    }
    const item = pick(quiz);
    eco.dailyQuiz = { a: String(item.a).toLowerCase(), at: now };
    saveSettings();
    return ctx.reply(`🧠 *Daily quiz:* ${item.q}\nAnswer within 1 hour: .daily <your answer>\nCorrect *180 coins* · wrong *50 coins*`);
  }),

  cmd('hangman', [], 'GAMES', 'Hangman word game', async (ctx) => {
    const arg = (ctx.args[0] || '').toLowerCase();
    if (arg === 'start' || !hangmanState.has(ctx.jid)) {
      const word = pick(hangmanWords);
      hangmanState.set(ctx.jid, { word, guessed: new Set(), wrong: 0 });
      return ctx.reply(`🪢 *Hangman* — guess a letter: .hangman a\nWord: ${word.split('').map(() => '_').join(' ')} (${word.length} letters)\nWrong guesses allowed: 6`);
    }
    const state = hangmanState.get(ctx.jid);
    if (!/^[a-z]$/.test(arg)) return ctx.reply('Guess one letter: .hangman a');
    if (state.guessed.has(arg)) return ctx.reply(`You already guessed *${arg}*.`);
    state.guessed.add(arg);
    if (!state.word.includes(arg)) state.wrong += 1;
    const shown = state.word.split('').map((c) => (state.guessed.has(c) ? c : '_')).join(' ');
    if (!shown.includes('_')) { hangmanState.delete(ctx.jid); return ctx.reply(`🎉 You win! The word was *${state.word}*`); }
    if (state.wrong >= 6) { hangmanState.delete(ctx.jid); return ctx.reply(`💀 Game over! The word was *${state.word}*`); }
    return ctx.reply(`🪢 ${shown}\nWrong: ${state.wrong}/6 · Guessed: ${[...state.guessed].join(', ')}`);
  }),
  cmd('math', [], 'GAMES', 'Math quiz', async (ctx) => {
    if (ctx.text && mathState.has(ctx.jid)) {
      const ans = mathState.get(ctx.jid);
      mathState.delete(ctx.jid);
      return ctx.reply(Number(ctx.text) === ans ? '✅ Correct! Fast brain 🔥' : `❌ Not correct. The answer is *${ans}*`);
    }
    const a = 3 + Math.floor(Math.random() * 40);
    const b = 3 + Math.floor(Math.random() * 30);
    const op = pick(['+', '-', '*']);
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    mathState.set(ctx.jid, ans);
    return ctx.reply(`🧮 *Math:* What is ${a} ${op} ${b}?\nReply: .math <answer>`);
  }),
  cmd('wyr', ['wouldyourather'], 'FUN', 'Would you rather', async (ctx) => ctx.reply(`🤔 ${pick(wouldYouRather)}`)),
  cmd('nhie', ['neverhaveiever'], 'FUN', 'Never have I ever', async (ctx) => ctx.reply(pick(neverHaveIEver))),
  cmd('ship', ['love', 'match'], 'FUN', 'Ship two people', async (ctx) => {
    const targets = targetJids(ctx);
    const a = targets[0] || ctx.sender;
    const b = targets[1] || targets[0];
    if (!b || a === b) return ctx.reply('Usage: .ship @person1 @person2');
    const seed = [...(a + b)].reduce((s, c) => s + c.charCodeAt(0), 0);
    const pct = 40 + (seed % 61);
    const hearts = '❤️'.repeat(Math.round(pct / 20)) + '🤍'.repeat(5 - Math.round(pct / 20));
    return ctx.reply(`💘 *Ship Result*\n@${numberOf(a)} + @${numberOf(b)}\n${hearts} *${pct}%*`, { mentions: [a, b] });
  }),
  cmd('character', ['whoami'], 'FUN', 'Your game character type', async (ctx) =>
    ctx.reply(`🎭 @${numberOf(ctx.sender)}, you are ${pick(characters)}.`, { mentions: [ctx.sender] })),
  cmd('meme', ['memes'], 'FUN', 'Random meme', async (ctx) => {
    try {
      const data = await fetchJson('https://meme-api.com/gimme');
      if (!data.url) throw new Error('empty');
      return sendImage(ctx, data.url, `😂 ${data.title || 'Meme'}`);
    } catch { return ctx.reply('😂 The meme service is not responding right now. Try again.'); }
  }),
  cmd('pokemon', [], 'FUN', 'Random Pokémon info', async (ctx) => {
    try {
      const id = ctx.args[0] ? ctx.args[0].toLowerCase() : 1 + Math.floor(Math.random() * 898);
      const data = await fetchJson(`https://pokeapi.co/api/v2/pokemon/${id}`);
      const types = data.types.map((t) => t.type.name).join(', ');
      const img = data.sprites?.other?.['official-artwork']?.front_default || data.sprites?.front_default;
      const caption = `⚡ *${data.name}* (#${data.id})\nType: ${types}\nHeight: ${data.height / 10}m · Weight: ${data.weight / 10}kg`;
      return img ? sendImage(ctx, img, caption) : ctx.reply(caption);
    } catch { return ctx.reply('⚡ Pokémon not found. Try .pokemon pikachu'); }
  }),
  cmd('greetbabe', ['greetwife', 'greetgirlfriend', 'mywife', 'mygirlfriend'], 'FUN', 'Sweet greeting for your wife or girlfriend', async (ctx) => {
    const target = targetJids(ctx)[0];
    if (!target) return ctx.reply('Usage: .greetbabe @person');
    const greetings = [
      `Hello my love @${numberOf(target)} 💖 You are the sweetest part of my day, and I am so grateful for you.`,
      `Good day, my beautiful queen @${numberOf(target)} 👑 Your smile makes everything brighter. I love you!`,
      `Hey sweetheart @${numberOf(target)} 🌹 Just a little reminder that you are loved, cherished, and always on my mind.`,
      `My darling @${numberOf(target)} ✨ I hope your day is as lovely and wonderful as you are.`,
      `Hello gorgeous @${numberOf(target)} 💕 Sending you hugs, kisses, and all my love today and always.`,
      `My love @${numberOf(target)} ❤️ You make my heart happy every single day. Thank you for being you.`,
    ];
    return ctx.reply(pick(greetings), { mentions: [target] });
  }),
  cmd('reply', [], 'FUN', 'Gentle noble reply to a quoted message', async (ctx) => {
    const target = targetJids(ctx)[0];
    if (!target) return ctx.reply('Quote a message and type .reply');
    const replies = [
      `With all due respect @${numberOf(target)} 🌹 thank you for your kind words. May your day be filled with peace and grace.`,
      `I hear you, @${numberOf(target)} ✨ and I truly appreciate you sharing that. Wishing you nothing but goodness.`,
      `Thank you kindly, @${numberOf(target)} 💐 Your message is received with gratitude and respect.`,
      `Well said, @${numberOf(target)} 👑 May honor and favor follow you in all you do.`,
      `With a grateful heart, @${numberOf(target)} 🙏 I wish you calm, strength, and every good thing.`,
      `You are appreciated, @${numberOf(target)} 🌟 Thank you for speaking with such grace.`,
    ];
    return ctx.reply(pick(replies), { mentions: [target] });
  }),
  cmd('toast', ['toastlady', 'approachlady'], 'FUN', 'Conversational toast: .toast @person (bot talks, waits for her reply each time)', async (ctx) => {
    let target = targetJids(ctx)[0];
    // In a DM the owner toasts the person they are chatting with.
    if (!target && !ctx.isGroup && ctx.isOwner) target = ctx.jid;
    if (!target) return ctx.reply('🥂 *Toast*\nUsage: .toast @person\nI will greet her respectfully, ask permission first, then continue step by step as she replies. She can stop at any time with .notoast.');
    if (numberOf(target) === String(ctx.ownerNumber || '')) return ctx.reply('😅 That is the bot owner. Tag another person: .toast @person');
    const starterName = ctx.settings?.ownerName || ctx.msg?.pushName || 'a friend';
    // Store both identities (phone JID + LID) when known: a mention may
    // carry one form while her reply arrives with the other.
    const targetAliases = [target];
    try {
      const map = ctx.sock?.signalRepository?.lidMapping;
      if (map && target.endsWith('@lid') && map.getPNForLID) targetAliases.push(await map.getPNForLID(target));
      if (map && target.endsWith('@s.whatsapp.net') && map.getLIDForPN) targetAliases.push(await map.getLIDForPN(target));
    } catch { /* one alias still matches her reply's authenticated IDs */ }
    const force = (ctx.isOwner || ctx.isSudo) && ctx.args.some((a) => a.toLowerCase() === 'force');
    const res = startToast({
      settings: ctx.settings, chatJid: ctx.jid, target, targetAliases, starter: ctx.sender,
      starterName, targetTag: `@${numberOf(target)}`, force,
    });
    if (!res.ok) return ctx.reply(`🥂 ${res.error}`);
    saveSettings();
    const send = ctx.replyDelayed || ctx.reply;
    const sent = await send(res.text, { mentions: res.mentions });
    if (sent?.key?.id) { res.session.openerId = sent.key.id; res.session.lastBotAt = Date.now(); saveSettings(); }
    return sent;
  }),
  cmd('toaststop', [], 'FUN', 'Stop a running toast in this chat', async (ctx) => {
    const target = targetJids(ctx)[0] || null;
    const stopped = stopToast({ settings: ctx.settings, chatJid: ctx.jid, sender: ctx.sender, senderAliases: [ctx.sender, ctx.senderPn, ctx.senderLid].filter(Boolean), isOwner: ctx.isOwner || ctx.isSudo, target });
    saveSettings();
    return ctx.reply(stopped ? '🛑 Toast stopped. No problem.' : 'No toast is running for you here.');
  }),
  cmd('notoast', [], 'FUN', 'Opt out: bot will never toast you again', async (ctx) => {
    optOutToast({ settings: ctx.settings, sender: ctx.sender, senderAliases: [ctx.sender, ctx.senderPn, ctx.senderLid].filter(Boolean) });
    saveSettings();
    return ctx.reply('✅ Done. I will never toast you again. Sorry for any disturbance 🙏');
  }),
  cmd('toastok', [], 'FUN', 'Opt back in to toast', async (ctx) => {
    const had = optInToast({ settings: ctx.settings, sender: ctx.sender, senderAliases: [ctx.sender, ctx.senderPn, ctx.senderLid].filter(Boolean) });
    saveSettings();
    return ctx.reply(had ? '✅ You have opted back in. Welcome back 🌹' : 'You had not opted out before; you are already opted in 🌹');
  }),
];
