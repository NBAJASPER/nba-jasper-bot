import { pick, fetchJson } from '../lib/utils.js';
import { truths, dares, compliments, pickups, quiz } from '../lib/fun.js';
import { saveSettings } from '../lib/settings.js';

const cmd = (name, aliases, category, desc, run) => ({ name, aliases, category, desc, run });

// small in-memory game state
const quizState = new Map(); // jid -> answer
const tttState = new Map(); // jid -> board array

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
    const result = user === bot ? 'Na draw! 🤝' : win[user] === bot ? 'You win! 🎉' : 'Bot win! 🤖';
    return ctx.reply(`You: *${user}* · Bot: *${bot}*\n${result}`);
  }),
  cmd('quiz', ['trivia'], 'GAMES', 'Quiz question', async (ctx) => {
    if (ctx.text && quizState.has(ctx.jid)) {
      const ans = quizState.get(ctx.jid);
      quizState.delete(ctx.jid);
      return ctx.reply(ctx.text.toLowerCase().includes(ans) ? '✅ Correct! Correct brain 🔥' : `❌ No be am. Answer na: *${ans}*`);
    }
    const item = pick(quiz);
    quizState.set(ctx.jid, item.a);
    return ctx.reply(`🧠 *Quiz:* ${item.q}\nReply: .quiz <your answer>`);
  }),
  cmd('tictactoe', ['ttt'], 'GAMES', 'Tic-tac-toe vs bot', async (ctx) => {
    const arg = (ctx.args[0] || '').toLowerCase();
    if (arg === 'start' || !tttState.has(ctx.jid)) {
      tttState.set(ctx.jid, Array(9).fill(''));
      return ctx.reply(`❌⭕ *Tic-Tac-Toe* — you be X, bot be O.\nPlay number 1-9: .ttt 5\n\n${tttBoard(tttState.get(ctx.jid))}`);
    }
    const pos = parseInt(arg, 10) - 1;
    const board = tttState.get(ctx.jid);
    if (!(pos >= 0 && pos < 9) || board[pos]) return ctx.reply(`Pick empty number 1-9.\n\n${tttBoard(board)}`);
    board[pos] = 'X';
    let winner = tttWinner(board);
    if (!winner) {
      const empty = board.map((v, i) => (v ? null : i)).filter((v) => v !== null);
      board[pick(empty)] = 'O';
      winner = tttWinner(board);
    }
    if (winner) tttState.delete(ctx.jid);
    const msg = winner === 'X' ? '🎉 You win!' : winner === 'O' ? '🤖 Bot win!' : winner === 'draw' ? '🤝 Draw!' : 'Your turn: .ttt <1-9>';
    return ctx.reply(`${tttBoard(board)}\n\n${msg}`);
  }),
  cmd('cat', [], 'ANIMALS', 'Random cat picture', async (ctx) => {
    try {
      const data = await fetchJson('https://api.thecatapi.com/v1/images/search');
      return sendImage(ctx, data[0].url, '🐱 Meow!');
    } catch { return ctx.reply('🐱 Cat service no respond now, try again.'); }
  }),
  cmd('dog', [], 'ANIMALS', 'Random dog picture', async (ctx) => {
    try {
      const data = await fetchJson('https://dog.ceo/api/breeds/image/random');
      return sendImage(ctx, data.message, '🐶 Woof!');
    } catch { return ctx.reply('🐶 Dog service no respond now, try again.'); }
  }),
  cmd('waifu', [], 'ANIME', 'Random waifu image', async (ctx) => {
    try {
      const data = await fetchJson('https://api.waifu.pics/sfw/waifu');
      return sendImage(ctx, data.url, '🌸 Waifu');
    } catch { return ctx.reply('🌸 Image service no respond now, try again.'); }
  }),
  cmd('neko', [], 'ANIME', 'Random neko image', async (ctx) => {
    try {
      const data = await fetchJson('https://api.waifu.pics/sfw/neko');
      return sendImage(ctx, data.url, '🐾 Neko');
    } catch { return ctx.reply('🐾 Image service no respond now, try again.'); }
  }),
  cmd('balance', ['bal', 'wallet'], 'ECONOMY', 'Check coin balance', async (ctx) => {
    const eco = ctx.settings.economy[ctx.sender] ||= { balance: 0, lastDaily: 0 };
    return ctx.reply(`💰 Balance: *${eco.balance} coins*\nClaim daily: .daily`);
  }),
  cmd('daily', [], 'ECONOMY', 'Claim daily coins', async (ctx) => {
    const eco = ctx.settings.economy[ctx.sender] ||= { balance: 0, lastDaily: 0 };
    const now = Date.now();
    if (now - eco.lastDaily < 86400000) return ctx.reply('⏳ You don claim today already. Come back tomorrow.');
    eco.lastDaily = now;
    eco.balance += 100;
    saveSettings();
    return ctx.reply(`🎁 +100 coins! Balance now: *${eco.balance} coins*`);
  }),
];
