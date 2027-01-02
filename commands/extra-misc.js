import { config } from '../config.js';
import { fetchJson, fetchText, fetchBuffer, pick, numberOf, targetJids, formatUptime } from '../lib/utils.js';
import { loadSettings, saveSettings, groupSettings, economyOf } from '../lib/settings.js';
import { presenceToggle } from '../lib/presence.js';
import { getGroupMetadata } from '../lib/groupmeta.js';
import { taggedMention } from '../lib/adminbadge.js';
import { createBeg, settleBeg, declineBeg, begState, BEG_MIN, BEG_MAX } from '../lib/beg.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });
const groupCmd = (name, aliases, desc, run, opts = {}) => cmd(name, aliases, 'GROUP', desc, run, { groupOnly: true, ...opts });
const ownerCmd = (name, aliases, desc, run, opts = {}) => cmd(name, aliases, 'OWNER', desc, run, { ownerOnly: true, ...opts });
const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

async function meta(ctx) { return getGroupMetadata(ctx.sock, ctx.jid); }
function adminsOf(m) { return m.participants.filter((p) => p.admin).map((p) => p.id); }
async function requireAdmin(ctx) {
  const m = await meta(ctx);
  const admins = adminsOf(m);
  const botId = ctx.sock.user?.id?.replace(/:\d+@/, '@');
  if (!admins.includes(botId)) { await ctx.reply('⚠️ Make the bot an admin first before I can do that.'); return null; }
  if (!ctx.isOwner && !admins.includes(ctx.sender)) { await ctx.reply('⚠️ Only a group admin can use this command.'); return null; }
  return m;
}

function cooldown(ctx, key, ms, label) {
  const eco = economyOf(ctx.sender);
  const now = Date.now();
  const left = ms - (now - (eco[key] || 0));
  if (left > 0) {
    const mins = Math.ceil(left / 60000);
    return `⏳ ${label} is on cooldown. Come back in about ${mins >= 60 ? `${Math.ceil(mins / 60)} hour(s)` : `${mins} minute(s)`}.`;
  }
  eco[key] = now;
  return null;
}
function earn(ctx, amount) {
  const eco = economyOf(ctx.sender);
  eco.balance += amount;
  saveSettings();
  return eco.balance;
}

async function aiText(prompt, system = 'You are NBA JASPER BOT, a friendly assistant. Reply briefly in plain English.') {
  if (config.openaiKey) {
    const data = await fetchJson('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.openaiKey}` },
      body: JSON.stringify({ model: config.openaiModel, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }),
    }, 30000);
    return data.choices?.[0]?.message?.content;
  }
  const out = (await fetchText(`https://text.pollinations.ai/${encodeURIComponent(`${system}\n\n${prompt}`)}`, 30000)).trim();
  if (!out || /free limit|unlimited replies|pollinations/i.test(out)) throw new Error('busy');
  return out.slice(0, 3500);
}
const aiCmd = (name, desc, instruction) => cmd(name, [], 'AI', desc, async (ctx) => {
  if (!ctx.text) return ctx.reply(`Usage: .${name} <your text>`);
  try {
    const out = await aiText(`${instruction}\n\n${ctx.text}`);
    if (!out) throw new Error('empty');
    return ctx.reply(`🤖 ${out}`);
  } catch {
    return ctx.reply('🤖 The AI service is busy right now. Try again in a minute.');
  }
});

const toggleSetting = (key, label, emoji) => async (ctx) => {
  const v = (ctx.args[0] || '').toLowerCase();
  if (v === 'on') ctx.settings[key] = true;
  else if (v === 'off') ctx.settings[key] = false;
  else return ctx.reply(`${emoji} ${label} is *${ctx.settings[key] ? 'ON' : 'OFF'}*. Use .${key} on/off`);
  saveSettings();
  return ctx.reply(`${emoji} ${label} is now *${ctx.settings[key] ? 'ON' : 'OFF'}*.`);
};

export default [
  // ---------- GROUP extra ----------
  groupCmd('antitag', [], 'Anti-tag protection on/off (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const v = (ctx.args[0] || '').toLowerCase();
    if (v === 'on') g.antitag = true; else if (v === 'off') g.antitag = false;
    else return ctx.reply(`🏷️ Antitag is *${g.antitag ? 'ON' : 'OFF'}* (mass-tag messages from non-admins get deleted). Use .antitag on/off`);
    saveSettings();
    return ctx.reply(`🏷️ Antitag is now *${g.antitag ? 'ON' : 'OFF'}*.`);
  }),
  groupCmd('rules', ['grouprules'], 'Show group rules', async (ctx) => {
    const g = groupSettings(ctx.jid);
    return ctx.reply(`📜 *Group Rules*\n${g.rules || 'No custom rules set yet. Admins: .setrules <rules>\n\nDefault: respect everyone, no spam, no links without permission, keep it fun 🎮'}`);
  }),
  groupCmd('setrules', [], 'Set group rules (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    if (!ctx.text) return ctx.reply('Usage: .setrules 1. No spam 2. Respect everyone');
    groupSettings(ctx.jid).rules = ctx.text.slice(0, 1000);
    saveSettings();
    return ctx.reply('✅ Group rules saved. Members can read them with .rules');
  }),
  groupCmd('poll', [], 'Create a poll', async (ctx) => {
    const [question, ...options] = ctx.text.split('|').map((s) => s.trim()).filter(Boolean);
    if (!question || options.length < 2) return ctx.reply('Usage: .poll Best gun? | M1887 | MP40 | UMP');
    try {
      return await ctx.sock.sendMessage(ctx.jid, {
        poll: { name: question.slice(0, 200), values: options.slice(0, 12).map((o) => o.slice(0, 80)), selectableCount: 1 },
      }, { quoted: ctx.msg });
    } catch {
      return ctx.reply(`📊 *Poll:* ${question}\n${options.map((o, i) => `${i + 1}. ${o}`).join('\n')}\nVote by replying with the option name.`);
    }
  }),
  groupCmd('vote', [], 'Vote in a quick poll', async (ctx) =>
    ctx.reply(ctx.text ? `🗳️ @${numberOf(ctx.sender)} voted for *${ctx.text}*` : 'Usage: .vote M1887', { mentions: [ctx.sender] })),
  groupCmd('addmember', ['invite', 'add'], 'How to add a member', async (ctx) => {
    try {
      const code = await ctx.sock.groupInviteCode(ctx.jid);
      return ctx.reply(`➕ Share this invite link to add members:\nhttps://chat.whatsapp.com/${code}\n(WhatsApp does not allow bots to add numbers directly.)`);
    } catch {
      return ctx.reply('➕ I could not get the invite link. Make the bot an admin first.');
    }
  }),
  groupCmd('setgicon', ['setgroupicon'], 'Set group icon from image (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted?.imageMessage && !ctx.msg.message?.imageMessage) return ctx.reply('🖼️ Reply to an image with .setgicon');
    try {
      const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
      const buffer = await downloadMediaMessage({ key: ctx.msg.key, message: quoted || ctx.msg.message }, 'buffer', {});
      await ctx.sock.updateProfilePicture(ctx.jid, buffer);
      return ctx.reply('✅ Group icon updated.');
    } catch {
      return ctx.reply('⚠️ I could not set the group icon. Make sure the bot is admin and the image is JPG/PNG.');
    }
  }),
  groupCmd('membercount', ['members'], 'Count group members', async (ctx) => {
    const m = await meta(ctx);
    return ctx.reply(`👥 *${m.subject}* has *${m.participants.length} members* and *${adminsOf(m).length} admins*.`);
  }),
  groupCmd('tagadmins', ['adminstag'], 'Tag all admins', async (ctx) => {
    const m = await meta(ctx);
    const admins = adminsOf(m);
    return ctx.reply(`👑 *Admins, your attention please!*\n${admins.map((a) => taggedMention(a, m, groupSettings(ctx.jid).adminbadge, numberOf)).join(' ')}${ctx.text ? `\n\n${ctx.text}` : ''}`, { mentions: admins });
  }),
  groupCmd('online', ['whoonline', 'onlinemembers', 'onlinecount'], 'List members online or typing now', async (ctx) => {
    // Presence-based list from lib/onlinemembers.js via the handler;
    // rate-limited per group, returns null when rate-limited.
    if (ctx.onlineMembers) return ctx.onlineMembers();
    return ctx.reply('🟢 No presence seen yet, so I cannot tell who is online right now. Try again shortly.\nOnly members whose WhatsApp shows presence can be listed.');
  }),
  groupCmd('delmessage', ['del', 'delete'], 'Delete a quoted message (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const quotedKey = ctx.msg.message?.extendedTextMessage?.contextInfo;
    if (!quotedKey?.stanzaId) return ctx.reply('🗑️ Reply to the message you want deleted with .delmessage');
    try {
      await ctx.sock.sendMessage(ctx.jid, {
        delete: { remoteJid: ctx.jid, fromMe: false, id: quotedKey.stanzaId, participant: quotedKey.participant },
      });
      return ctx.reply('🗑️ Message deleted.');
    } catch {
      return ctx.reply('⚠️ I could not delete that message. It may be too old.');
    }
  }),
  groupCmd('slowmode', [], 'Slow mode info (admin)', async (ctx) => {
    if (!(await requireAdmin(ctx))) return;
    const g = groupSettings(ctx.jid);
    const seconds = parseInt(ctx.args[0], 10);
    if (Number.isFinite(seconds)) {
      g.slowmode = Math.max(0, Math.min(3600, seconds));
      saveSettings();
      return ctx.reply(g.slowmode ? `🐢 Slow mode set to *${g.slowmode}s* between messages (recorded for admins; pair with .antispam on for flood control).` : '🐢 Slow mode is OFF.');
    }
    return ctx.reply(`🐢 Slow mode: *${g.slowmode ? `${g.slowmode}s` : 'OFF'}*\nSet it: .slowmode 30  (0 = off)`);
  }),

  // ---------- ECONOMY extra ----------
  cmd('weekly', [], 'ECONOMY', 'Weekly prediction: .weekly 1-6', async (ctx) => {
    const guess = parseInt(ctx.args[0], 10);
    if (!(guess >= 1 && guess <= 6)) return ctx.reply('🔮 *Weekly prediction*\nPick a number 1-6: .weekly 4\nExact hit pays *900 coins*, a miss still pays *150 coins*. Once every 7 days.');
    const wait = cooldown(ctx, 'lastWeekly', 7 * 86400000, 'Weekly prediction');
    if (wait) return ctx.reply(wait);
    const rolled = rand(1, 6);
    const prize = guess === rolled ? 900 : 150;
    return ctx.reply(`🔮 You predicted *${guess}*, the wheel stopped at *${rolled}*.\n${guess === rolled ? '🎉 Exact hit!' : 'No exact hit.'} Paid *${prize} coins*. Balance: *${earn(ctx, prize)}*`);
  }),
  cmd('beg', [], 'ECONOMY', 'Ask a person for coins: .beg @user 100 [reason]', async (ctx) => {
    const [target] = targetJids(ctx);
    const amount = parseInt(ctx.args.find((a) => /^\d+$/.test(a)) || '', 10);
    if (!ctx.isGroup || !target || target === ctx.sender || !amount) {
      return ctx.reply(`🥺 *Beg a real person, not a stranger*\nIn a group: .beg @user 100 [reason]\nAmount ${BEG_MIN}-${BEG_MAX} coins. They choose: .give, .give 50, or .decline. Request expires in 30 minutes.\nNo coins are created — only their coins can move.`);
    }
    const reason = ctx.text.replace(/@\S+/g, '').replace(new RegExp(`\\b${amount}\\b`), '').trim().slice(0, 80);
    const res = createBeg(ctx.settings, { chat: ctx.jid, requester: ctx.sender, target, amount, reason });
    if (!res.ok) {
      const msgs = {
        amount: `🥺 Amount must be ${BEG_MIN}-${BEG_MAX} coins.`,
        optout: '🥺 That person has beg requests turned off.',
        blocked: '🥺 That person is not accepting beg requests from you.',
        pending: '🥺 You already have one pending beg request. Wait for it to be answered or expire (30 minutes).',
        daily: '🥺 Beg limit reached: 3 requests per day.',
        'same-target': '🥺 You already asked that person in the last 24 hours. Ask someone else.',
      };
      return ctx.reply(msgs[res.error] || '🥺 Usage: .beg @user 100 [reason]');
    }
    saveSettings();
    return ctx.reply(`🥺 @${numberOf(target)}, @${numberOf(ctx.sender)} is asking you for *${amount} coins*${reason ? `\nReason: ${reason}` : ''}\n\nYour choice only:\n• .give — give all ${amount}\n• .give 50 — give part\n• .decline — close it quietly\nExpires in 30 minutes.`, { mentions: [target, ctx.sender] });
  }),
  cmd('give', [], 'ECONOMY', 'Give coins to someone who begged you: .give [amount]', async (ctx) => {
    const amount = ctx.args[0] == null ? null : parseInt(ctx.args[0], 10);
    if (amount != null && (!Number.isInteger(amount) || amount <= 0)) return ctx.reply('Usage: .give  (all)  or  .give 50  (part)');
    const res = settleBeg(ctx.settings, economyOf, ctx.jid, ctx.sender, amount);
    if (!res.ok) {
      if (res.error === 'none') return ctx.reply('🤲 No pending beg request for you in this chat.');
      if (res.error === 'amount') return ctx.reply(`🤲 Give between 1 and *${res.request.amount} coins*.`);
      return ctx.reply(`🤲 You only have *${res.balance} coins*. Give a smaller part: .give ${Math.max(1, res.balance)}`);
    }
    saveSettings();
    return ctx.reply(`🤲 @${numberOf(ctx.sender)} gave *${res.amount} coins* to @${numberOf(res.request.requester)}.\nGiver balance: *${res.fromBalance}* · Receiver balance: *${res.toBalance}*`, { mentions: [ctx.sender, res.request.requester] });
  }),
  cmd('decline', [], 'ECONOMY', 'Quietly decline a beg request', async (ctx) => {
    const req = declineBeg(ctx.settings, ctx.jid, ctx.sender);
    if (!req) return ctx.reply('🤲 No pending beg request for you in this chat.');
    saveSettings();
    return ctx.reply('🤲 Okay, request closed.');
  }),
  cmd('begoff', [], 'ECONOMY', 'Stop receiving beg requests', async (ctx) => {
    begState(ctx.settings).optout[ctx.sender] = true;
    saveSettings();
    return ctx.reply('🔕 Beg requests OFF for you. Turn back on: .begon');
  }),
  cmd('begon', [], 'ECONOMY', 'Receive beg requests again', async (ctx) => {
    delete begState(ctx.settings).optout[ctx.sender];
    saveSettings();
    return ctx.reply('🔔 Beg requests ON for you. Turn off anytime: .begoff');
  }),
  cmd('begblock', [], 'ECONOMY', 'Block a person from begging you: .block @user', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target || target === ctx.sender) return ctx.reply('🚫 Usage: .begblock @user — that person can no longer beg you.');
    const s = begState(ctx.settings);
    (s.blocked[ctx.sender] ||= {})[target] = true;
    saveSettings();
    return ctx.reply(`🚫 @${numberOf(target)} can no longer send you beg requests.`, { mentions: [target] });
  }),
  cmd('deposit', ['dep'], 'ECONOMY', 'Deposit coins to bank', async (ctx) => {
    const eco = economyOf(ctx.sender);
    eco.bank ||= 0;
    const amount = ctx.args[0] === 'all' ? eco.balance : parseInt(ctx.args[0], 10);
    if (!amount || amount <= 0 || amount > eco.balance) return ctx.reply(`🏦 Usage: .deposit 100 / .deposit all\nWallet: *${eco.balance}* · Bank: *${eco.bank}*`);
    eco.balance -= amount;
    eco.bank += amount;
    saveSettings();
    return ctx.reply(`🏦 Deposited *${amount} coins*. Wallet: *${eco.balance}* · Bank: *${eco.bank}*`);
  }),
  cmd('withdraw', ['with'], 'ECONOMY', 'Withdraw coins from bank', async (ctx) => {
    const eco = economyOf(ctx.sender);
    eco.bank ||= 0;
    const amount = ctx.args[0] === 'all' ? eco.bank : parseInt(ctx.args[0], 10);
    if (!amount || amount <= 0 || amount > eco.bank) return ctx.reply(`🏦 Usage: .withdraw 100 / .withdraw all\nWallet: *${eco.balance}* · Bank: *${eco.bank}*`);
    eco.bank -= amount;
    eco.balance += amount;
    saveSettings();
    return ctx.reply(`🏦 Withdrew *${amount} coins*. Wallet: *${eco.balance}* · Bank: *${eco.bank}*`);
  }),
  cmd('networth', ['nw'], 'ECONOMY', 'Your total net worth', async (ctx) => {
    const eco = economyOf(ctx.sender);
    return ctx.reply(`💎 *Net Worth* @${numberOf(ctx.sender)}\n👛 Wallet: *${eco.balance} coins*\n🏦 Bank: *${eco.bank || 0} coins*\n🎒 Items: *${eco.inventory.length}*\nTotal coins: *${eco.balance + (eco.bank || 0)}*`, { mentions: [ctx.sender] });
  }),
  cmd('duel', [], 'ECONOMY', 'Opt-in coin duel: .duel @user 100', async (ctx) => {
    const [target] = targetJids(ctx);
    const amount = parseInt(ctx.args.find((a) => /^\d+$/.test(a)) || '', 10);
    if (!ctx.isGroup || !target || target === ctx.sender || !(amount >= 10 && amount <= 1000)) {
      return ctx.reply('⚔️ *Opt-in duel* (nobody loses coins without agreeing)\nIn a group: .duel @user 100  (10-1000 coins)\nThey accept with .acceptduel or refuse with .declineduel. Winner takes the stake from the loser.');
    }
    if (economyOf(ctx.sender).balance < amount) return ctx.reply(`⚔️ You only have *${economyOf(ctx.sender).balance} coins*.`);
    ctx.settings.duelState ||= {};
    const now = Date.now();
    for (const [k, d] of Object.entries(ctx.settings.duelState)) if (d.expires <= now) delete ctx.settings.duelState[k];
    if (ctx.settings.duelState[ctx.sender]) return ctx.reply('⚔️ You already have a pending duel challenge (expires in 10 minutes).');
    ctx.settings.duelState[ctx.sender] = { chat: ctx.jid, challenger: ctx.sender, target, amount, expires: now + 600000 };
    saveSettings();
    return ctx.reply(`⚔️ @${numberOf(target)}, @${numberOf(ctx.sender)} challenges you to a *${amount} coin* duel.\n• .acceptduel — fight, winner takes ${amount} from the loser\n• .declineduel — refuse, lose nothing\nExpires in 10 minutes.`, { mentions: [target, ctx.sender] });
  }),
  cmd('acceptduel', [], 'ECONOMY', 'Accept a duel challenge', async (ctx) => {
    ctx.settings.duelState ||= {};
    const now = Date.now();
    const entry = Object.entries(ctx.settings.duelState).find(([, d]) => d.chat === ctx.jid && d.target === ctx.sender && d.expires > now);
    if (!entry) return ctx.reply('⚔️ No duel challenge waiting for you in this chat.');
    const [key, d] = entry;
    const a = economyOf(d.challenger);
    const b = economyOf(ctx.sender);
    if (a.balance < d.amount || b.balance < d.amount) {
      delete ctx.settings.duelState[key];
      saveSettings();
      return ctx.reply('⚔️ Duel cancelled — one side no longer has enough coins. Nobody lost anything.');
    }
    const winner = Math.random() < 0.5 ? d.challenger : ctx.sender;
    const loser = winner === d.challenger ? ctx.sender : d.challenger;
    economyOf(loser).balance -= d.amount;
    economyOf(winner).balance += d.amount;
    delete ctx.settings.duelState[key];
    saveSettings();
    return ctx.reply(`⚔️ Duel done! @${numberOf(winner)} wins *${d.amount} coins* from @${numberOf(loser)}.\n@${numberOf(d.challenger)}: *${a.balance}* · @${numberOf(ctx.sender)}: *${b.balance}*`, { mentions: [winner, loser] });
  }),
  cmd('declineduel', [], 'ECONOMY', 'Refuse a duel challenge', async (ctx) => {
    ctx.settings.duelState ||= {};
    const entry = Object.entries(ctx.settings.duelState).find(([, d]) => d.chat === ctx.jid && d.target === ctx.sender);
    if (!entry) return ctx.reply('⚔️ No duel challenge waiting for you in this chat.');
    delete ctx.settings.duelState[entry[0]];
    saveSettings();
    return ctx.reply('⚔️ Duel refused. Nobody lost anything.');
  }),
  cmd('gamble', ['bet'], 'ECONOMY', 'Gamble coins: .gamble 100 (capped, house edge)', async (ctx) => {
    const bet = parseInt(ctx.args[0], 10);
    const eco = economyOf(ctx.sender);
    const cap = Math.min(500, Math.floor(eco.balance * 0.25));
    if (!bet || bet < 10) return ctx.reply(`🎲 Usage: .gamble 100\nBet 10-500 coins, max 25% of your balance (your cap now: *${Math.max(0, cap)}*).\nRoll 4-6 (50% chance) to win *90% of your bet* as profit; roll 1-3 and you lose the bet. The house keeps an edge — gamble small.`);
    if (bet > cap) return ctx.reply(`🎲 Bet too big. Your cap is *${cap} coins* (max 500 and max 25% of balance). Balance: *${eco.balance}*`);
    const roll = rand(1, 6);
    const win = roll >= 4;
    const profit = Math.floor(bet * 0.9);
    eco.balance += win ? profit : -bet;
    saveSettings();
    return ctx.reply(`🎲 You rolled *${roll}*. ${win ? `🎉 Profit *${profit} coins*!` : `💸 Lost *${bet} coins*.`} Balance: *${eco.balance}*`);
  }),
  cmd('fish', ['fishing'], 'ECONOMY', 'Fishing: .fish safe / risky (bait costs coins)', async (ctx) => {
    const mode = (ctx.args[0] || '').toLowerCase();
    if (!['safe', 'risky'].includes(mode)) return ctx.reply('🎣 *Fishing — choose:*\n• .fish safe — bait *10 coins*, catch sells for 30-80\n• .fish risky — bait *50 coins*, 45% chance of a 100-300 catch, otherwise the bait is gone\nEvery 30 minutes.');
    const eco = economyOf(ctx.sender);
    const bait = mode === 'safe' ? 10 : 50;
    if (eco.balance < bait) return ctx.reply(`🎣 Bait costs *${bait} coins*, you have *${eco.balance}*. Claim .daily safe first.`);
    const wait = cooldown(ctx, 'lastFish', 1800000, 'Fishing');
    if (wait) return ctx.reply(wait);
    eco.balance -= bait;
    if (mode === 'risky' && Math.random() >= 0.45) {
      saveSettings();
      return ctx.reply(`🎣 The big one escaped and took your bait. Lost *${bait} coins*. Balance: *${eco.balance}*`);
    }
    const fish = pick(mode === 'safe' ? ['🐟 tilapia', '🦀 crab', '🐠 small fish'] : ['🐠 golden fish', '🦈 baby shark', '🐡 pufferfish']);
    const amount = mode === 'safe' ? rand(30, 80) : rand(100, 300);
    eco.balance += amount;
    saveSettings();
    return ctx.reply(`🎣 You caught ${fish}! Sold for *${amount} coins* (bait was ${bait}). Balance: *${eco.balance}*`);
  }),
  cmd('cooldowns', ['cd'], 'ECONOMY', 'Your reward cooldowns', async (ctx) => {
    const eco = economyOf(ctx.sender);
    const left = (key, ms) => {
      const msLeft = ms - (Date.now() - (eco[key] || 0));
      return msLeft <= 0 ? '✅ ready' : `⏳ ${Math.ceil(msLeft / 60000)} min`;
    };
    return ctx.reply(`⏰ *Cooldowns*\nDaily: ${left('lastDaily', 86400000)}\nWeekly prediction: ${left('lastWeekly', 7 * 86400000)}\nWork: ${left('lastWork', 3600000)}\nFish: ${left('lastFish', 1800000)}`);
  }),

  // ---------- AI extra ----------
  cmd('imagine2', ['imaginepro'], 'AI', 'AI image, anime style', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .imagine2 naruto style ninja legend');
    try {
      const prompt = `anime style, ${ctx.text}, vibrant, detailed`;
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&seed=${rand(1, 999999)}&model=turbo&nologo=true`;
      const image = await fetchBuffer(url, {}, 60000);
      if (image.length < 1000) throw new Error('empty');
      return ctx.send({ image, caption: `🎨 *${ctx.text}* (anime style)` });
    } catch { return ctx.reply('🎨 The image service is busy right now. Try again in a minute.'); }
  }),
  aiCmd('gemini', 'Ask AI (Gemini style)', 'Answer this question helpfully:'),
  aiCmd('aiwrite', 'AI writing help', 'Write this for me, polished and ready to send:'),
  aiCmd('aisummarize', 'AI summarizer', 'Summarize this text in a few short bullet points:'),
  aiCmd('aitranslate', 'AI translator', 'Translate this text to English (if it is already English, translate to Nigerian Pidgin-free simple English and explain):'),
  aiCmd('aicode', 'AI code help', 'Write clean code for this request, with a short explanation:'),
  aiCmd('aistory', 'AI story generator', 'Write a short exciting story about:'),
  aiCmd('aipoem', 'AI poem generator', 'Write a short beautiful poem about:'),
  aiCmd('aiquote', 'AI motivational quote', 'Give one original motivational quote about this topic, with a one-line explanation:'),
  aiCmd('aiadvice', 'AI advice', 'Give practical advice about:'),

  // ---------- MEDIA extra ----------
  cmd('songsearch', ['findsong'], 'MEDIA', 'Search for a song', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .songsearch Asake Lonely At The Top');
    try {
      const data = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(ctx.text)}&media=music&limit=5`, {}, 8000);
      if (!data.results?.length) throw new Error('empty');
      return ctx.reply(`🎵 *Song results*\n${data.results.map((r) => `• ${r.artistName} — ${r.trackName} (${r.primaryGenreName})`).join('\n')}\n\nLyrics: .lyrics Artist - Title`);
    } catch { return ctx.reply('🎵 No song found. Check the spelling.'); }
  }),
  cmd('movieinfo', ['movie', 'film'], 'MEDIA', 'Movie/show info', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .movieinfo Naruto');
    try {
      const data = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(ctx.text)}`, {}, 8000);
      const show = data?.[0]?.show;
      if (!show) throw new Error('empty');
      const summary = (show.summary || '').replace(/<[^>]+>/g, '').slice(0, 500);
      return ctx.reply(`🎬 *${show.name}* (${show.premiered?.slice(0, 4) || '?'})\n⭐ Rating: ${show.rating?.average || 'N/A'}\n🎭 Genres: ${(show.genres || []).join(', ')}\n📝 ${summary}`);
    } catch { return ctx.reply('🎬 No movie/show found with that name.'); }
  }),
  cmd('animesearch', ['anime'], 'MEDIA', 'Search anime info', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .animesearch Naruto');
    try {
      const data = await fetchJson(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(ctx.text)}&limit=3`, {}, 10000);
      if (!data.data?.length) throw new Error('empty');
      return ctx.reply(`🌸 *Anime results*\n${data.data.map((a) => `• *${a.title}* (${a.year || '?'}) ⭐${a.score || 'N/A'} · ${a.episodes || '?'} episodes`).join('\n')}`);
    } catch { return ctx.reply('🌸 Anime search is busy. Try again later.'); }
  }),
  cmd('mangasearch', ['manga'], 'MEDIA', 'Search manga info', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .mangasearch One Piece');
    try {
      const data = await fetchJson(`https://api.jikan.moe/v4/manga?q=${encodeURIComponent(ctx.text)}&limit=3`, {}, 10000);
      if (!data.data?.length) throw new Error('empty');
      return ctx.reply(`📚 *Manga results*\n${data.data.map((a) => `• *${a.title}* ⭐${a.score || 'N/A'} · ${a.chapters || '?'} chapters`).join('\n')}`);
    } catch { return ctx.reply('📚 Manga search is busy. Try again later.'); }
  }),
  cmd('wallpaper', ['wp'], 'MEDIA', 'Random wallpaper', async (ctx) => {
    const seed = ctx.text || String(rand(1, 99999));
    const url = `https://picsum.photos/seed/${encodeURIComponent(seed)}/1080/1920`;
    try {
      return await ctx.sock.sendMessage(ctx.jid, { image: { url }, caption: '🖼️ Wallpaper' }, { quoted: ctx.msg });
    } catch { return ctx.reply(`🖼️ Wallpaper: ${url}`); }
  }),
  cmd('imagesearch', ['img', 'gimage'], 'MEDIA', 'Search an image', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .imagesearch gaming setup');
    const url = `https://loremflickr.com/1024/768/${encodeURIComponent(ctx.text.replace(/\s+/g, ','))}`;
    try {
      return await ctx.sock.sendMessage(ctx.jid, { image: { url }, caption: `🖼️ ${ctx.text}` }, { quoted: ctx.msg });
    } catch { return ctx.reply(`🖼️ Image: ${url}`); }
  }),
  cmd('ytsearch', ['youtube'], 'MEDIA', 'YouTube search link', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .ytsearch free fire headshot tutorial');
    return ctx.reply(`▶️ YouTube results for *${ctx.text}*:\nhttps://www.youtube.com/results?search_query=${encodeURIComponent(ctx.text)}\n(Info only — this bot does not download videos.)`);
  }),
  cmd('news', ['headlines'], 'MEDIA', 'Latest headlines', async (ctx) => {
    try {
      const xml = await fetchText('https://punchng.com/feed/', 10000);
      const titles = [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g)]
        .map((m) => m[1].trim()).filter(Boolean).slice(0, 5);
      if (!titles.length) throw new Error('empty');
      return ctx.reply(`📰 *Latest headlines (Punch Nigeria)*\n${titles.map((t) => `• ${t}`).join('\n')}`);
    } catch { return ctx.reply('📰 News service is busy right now. Try again later.'); }
  }),
  cmd('football', ['soccer'], 'MEDIA', 'Football team info', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .football Arsenal');
    try {
      const data = await fetchJson(`https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(ctx.text)}`, {}, 8000);
      const team = data?.teams?.[0];
      if (!team) throw new Error('empty');
      return ctx.reply(`⚽ *${team.strTeam}*\n🏟️ ${team.strStadium || ''}\n🏆 ${team.strLeague || ''}\n📍 ${team.strCountry || ''} · Founded ${team.intFormedYear || '?'}\n${(team.strDescriptionEN || '').slice(0, 400)}`);
    } catch { return ctx.reply('⚽ Team not found. Try: .football Arsenal'); }
  }),
  cmd('pinterest', ['pin'], 'MEDIA', 'Pinterest search link', async (ctx) => {
    if (!ctx.text) return ctx.reply('Usage: .pinterest anime wallpaper');
    return ctx.reply(`📌 Pinterest results for *${ctx.text}*:\nhttps://www.pinterest.com/search/pins/?q=${encodeURIComponent(ctx.text)}`);
  }),
  cmd('tiktokinfo', [], 'MEDIA', 'TikTok profile link', async (ctx) => {
    const user = (ctx.args[0] || '').replace(/^@/, '');
    if (!user) return ctx.reply(`🎵 Usage: .tiktokinfo username\nFollow the store: ${config.store.tiktok}`);
    return ctx.reply(`🎵 TikTok profile: https://www.tiktok.com/@${user}\n(Info only — no downloads.)`);
  }),
  cmd('iginfo', [], 'MEDIA', 'Instagram profile link', async (ctx) => {
    const user = (ctx.args[0] || '').replace(/^@/, '');
    if (!user) return ctx.reply('📸 Usage: .iginfo username');
    return ctx.reply(`📸 Instagram profile: https://www.instagram.com/${user}/\n(Info only — no downloads.)`);
  }),

  // ---------- STORE extra ----------
  cmd('prices', [], 'STORE', 'Full store price list', async (ctx) => {
    const o = loadSettings().v4Owner || {};
    const overrides = Object.entries(o.prices || {}).map(([k, v]) => `• ${k}: *₦${Number(v).toLocaleString()}*`).join('\n');
    const promo = o.promo && o.promo.expiry >= new Date().toISOString().slice(0, 10) ? `\n🔥 Promo: ${o.promo.text} (until ${o.promo.expiry})` : '';
    return ctx.reply(`💰 *${config.store.name} — Prices*\n🎯 Medium Sensitivity + Tweak: *₦2,000* · High Sensitivity: *₦7,000*\n🏆 Rank Up: *₦50/star* (Heroic 30→40 ₦500, 100+ stars ₦100/star, squad play, no login)\n💎 Diamonds by UID: 110 ₦1,471 · 231 ₦2,942 · 583 ₦7,355 · 1,188 ₦14,710 · 2,420 ₦29,420\n📶 Data: MTN 1GB ₦500/2GB ₦900/5GB ₦1,850 · Airtel 2GB ₦900/5GB ₦2,150 · Glo 1GB ₦300/2.5GB ₦480 · 9mobile 1GB ₦550\n🔋 20,000mAh Power Bank: *₦10,000*\n🌐 Website promo to 1 Feb 2027: Landing ₦10,000 · Business ₦30,000 · Store ₦60,000\n\nOrder: .order or WhatsApp ${config.store.whatsapp}\nPrices can change — confirm before you pay.${overrides ? `\n\nUpdated prices:\n${overrides}` : ''}${promo}`);
  }),
  cmd('promo', ['promos', 'offers'], 'STORE', 'Current store promos', async (ctx) =>
    ctx.reply(`🔥 *Current Promos*\n🌐 Website Creation promo until February 1st: Landing ₦10,000 · Business ₦30,000 · Store ₦60,000\n🔋 20,000mAh Power Bank: ₦10,000\n📶 Cheap data from ₦300\n\n🌐 ${config.store.website}`)),
  cmd('referral', ['refer'], 'STORE', 'Refer friends to the store', async (ctx) =>
    ctx.reply(`🤝 *Refer & Earn*\nShare the store with your squad:\n🌐 ${config.store.website}\n📲 WhatsApp: ${config.store.whatsapp}\nTell them to mention your name when they order!`)),
  cmd('carry1st', [], 'STORE', 'Carry1st diamond top-up link', async (ctx) =>
    ctx.reply('💎 *Free Fire Diamond Top-Up*\nTop up yourself here: https://shop.carry1st.com/?aff=mubarak\nOr send your UID on WhatsApp and we top up for you.')),
  cmd('jforce', ['jumia'], 'STORE', 'Jumia gear orders', async (ctx) =>
    ctx.reply(`🛒 *Gaming Gear via Jumia*\nWe can order power banks, earbuds, headsets and more for you through Jumia — delivery to your door.\nMessage us what you want: WhatsApp ${config.store.whatsapp}`)),
  cmd('uidcheck', ['uid'], 'STORE', 'Check Free Fire UID format', async (ctx) => {
    const uid = (ctx.args[0] || '').replace(/\D/g, '');
    if (!uid) return ctx.reply('Usage: .uidcheck 1234567890');
    const ok = uid.length >= 8 && uid.length <= 12;
    return ctx.reply(ok ? `✅ UID *${uid}* looks correct (${uid.length} digits). Send it with your diamond pack to order.` : `⚠️ UID *${uid}* looks wrong (${uid.length} digits). Free Fire UIDs are usually 8–12 digits. Check your profile.`);
  }),
  cmd('starcalc', [], 'STORE', 'Calculate rank-up price', async (ctx) => {
    const stars = parseInt(ctx.args[0], 10);
    if (!stars || stars <= 0) return ctx.reply('Usage: .starcalc 20  (how many stars?)');
    const price = stars === 10 ? 500 : stars >= 100 ? stars * 100 : stars * 50;
    return ctx.reply(`⭐ ${stars} stars = *₦${price.toLocaleString()}*\n(Heroic 30→40 stars special: ₦500 · 100+ stars: ₦100/star)\nOrder: .order or WhatsApp ${config.store.whatsapp}`);
  }),
  cmd('datacalc', [], 'STORE', 'Data plan price check', async (ctx) => {
    const table = {
      mtn: { '1gb': 500, '2gb': 900, '5gb': 1850 },
      airtel: { '2gb': 900, '5gb': 2150 },
      glo: { '1gb': 300, '2.5gb': 480 },
      '9mobile': { '1gb': 550 },
    };
    const network = (ctx.args[0] || '').toLowerCase();
    const plan = (ctx.args[1] || '').toLowerCase();
    const price = table[network]?.[plan];
    if (!price) return ctx.reply('Usage: .datacalc glo 1gb\nNetworks: MTN (1GB/2GB/5GB), Airtel (2GB/5GB), Glo (1GB/2.5GB), 9mobile (1GB)');
    return ctx.reply(`📶 ${network.toUpperCase()} ${plan.toUpperCase()} = *₦${price.toLocaleString()}*\nPay Moniepoint *${config.payments.data.number}* (${config.payments.data.name}), send proof + number + plan.`);
  }),
  cmd('contact', ['contactus'], 'STORE', 'Contact the store', async (ctx) =>
    ctx.reply(`📲 *Contact ${config.store.name}*\nWhatsApp: ${config.store.whatsapp}\n🔗 ${config.store.whatsappLink}\n📧 ${config.store.email}\n🎵 TikTok: ${config.store.tiktok}\n🌐 ${config.store.website}`)),
  cmd('delivery', ['shipping'], 'STORE', 'Delivery information', async (ctx) =>
    ctx.reply(`🚚 *Delivery*\n🎮 Digital services (sensitivity, rank, diamonds, data, websites): delivered online after payment confirmation.\n🔋 Physical gear: delivery arranged on WhatsApp, or via Jumia to your door.\nQuestions: ${config.store.whatsapp}`)),

  // ---------- OWNER extra ----------
  ownerCmd('autostatus', [], 'Auto-view status on/off', toggleSetting('autostatus', 'Autostatus', '👀'), { sudoAllowed: true }),
  ownerCmd('autobio', [], 'Auto-bio on/off', toggleSetting('autobio', 'Autobio', '📝')),
  ownerCmd('alwaysonline', [], 'Always online on/off for group/private chat (.alwaysonline gc/private on/off)', presenceToggle({ command: 'alwaysonline', gcKey: 'alwaysOnlineGc', privateKey: 'alwaysOnlinePrivate', label: 'Always online', emoji: '🟢' }), { sudoAllowed: true }),
  ownerCmd('maintenance', [], 'Maintenance mode on/off', toggleSetting('maintenance', 'Maintenance mode', '🛠️'), { sudoAllowed: true }),
  ownerCmd('setpp', ['setppbot'], 'Set bot profile picture', async (ctx) => {
    const quoted = ctx.msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted?.imageMessage && !ctx.msg.message?.imageMessage) return ctx.reply('🖼️ Reply to an image with .setpp');
    try {
      const { downloadMediaMessage } = await import('@whiskeysockets/baileys');
      const buffer = await downloadMediaMessage({ key: ctx.msg.key, message: quoted || ctx.msg.message }, 'buffer', {});
      const botJid = ctx.sock.user?.id?.replace(/:\d+@/, '@');
      await ctx.sock.updateProfilePicture(botJid, buffer);
      return ctx.reply('✅ Bot profile picture updated.');
    } catch {
      return ctx.reply('⚠️ I could not set the profile picture. Try a JPG/PNG image.');
    }
  }),
  ownerCmd('block', [], 'Block a user on WhatsApp', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('Usage: .begblock @user');
    try {
      await ctx.sock.updateBlockStatus(target, 'block');
      return ctx.reply(`🚫 @${numberOf(target)} blocked.`, { mentions: [target] });
    } catch { return ctx.reply('⚠️ I could not block that user.'); }
  }),
  ownerCmd('unblock', [], 'Unblock a user on WhatsApp', async (ctx) => {
    const [target] = targetJids(ctx);
    if (!target) return ctx.reply('Usage: .unblock @user');
    try {
      await ctx.sock.updateBlockStatus(target, 'unblock');
      return ctx.reply(`✅ @${numberOf(target)} unblocked.`, { mentions: [target] });
    } catch { return ctx.reply('⚠️ I could not unblock that user.'); }
  }),
  ownerCmd('joingroup', ['join'], 'Join a group by invite link', async (ctx) => {
    const code = (ctx.text.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/) || [])[1] || ctx.args[0];
    if (!code) return ctx.reply('Usage: .joingroup https://chat.whatsapp.com/xxxx');
    try {
      const jid = await ctx.sock.groupAcceptInvite(code);
      return ctx.reply(`✅ Joined group: ${jid}`);
    } catch { return ctx.reply('⚠️ I could not join that group. The link may be expired.'); }
  }),
  ownerCmd('leavegroup', ['leave', 'leavegc'], 'Leave this group', async (ctx) => {
    if (!ctx.isGroup) return ctx.reply('👥 This command is for groups only.');
    await ctx.reply('👋 Leaving this group. Goodbye!');
    try { await ctx.sock.groupLeave(ctx.jid); } catch { /* ignore */ }
    return null;
  }),
  ownerCmd('backup', ['exportsettings'], 'Export bot settings summary', async (ctx) => {
    const s = loadSettings();
    return ctx.reply(`💾 *Settings Backup Summary*\nMode: ${s.mode || config.mode} · Prefix: ${s.prefix || config.prefix}\nGroups tracked: ${Object.keys(s.groups).length}\nUsers: ${Object.keys(s.users).length} · Premium: ${Object.keys(s.premium).length} · Banned: ${s.banned.length}\nCommands used: ${s.stats.commands}\nUptime: ${formatUptime(Date.now() - ctx.startedAt)}\n\nFull data lives in data/settings.json on the server — copy that file to back up.`);
  }),

  // ---------- GENERAL extra ----------
  cmd('support', ['helpsupport'], 'GENERAL', 'Get support', async (ctx) =>
    ctx.reply(`🆘 *Support*\nStore orders & premium: WhatsApp ${config.store.whatsapp}\n📧 ${config.store.email}\nBot commands: type ${ctx.prefix}menu\nPairing help: type ${ctx.prefix}tutorial`)),
  cmd('donate', ['supportbot'], 'GENERAL', 'Support the bot owner', async (ctx) =>
    ctx.reply(`❤️ *Support ${config.botName}*\nIf this bot helps you, you can support the owner:\n🏦 OPay: *9150984798* (Mubarak Ibrahim)\nThank you! 🙏`)),
  cmd('deploy', ['deploybot'], 'GENERAL', 'Deploy your own bot', async (ctx) =>
    ctx.reply(`🚀 *Deploy Your Own ${config.botName}*\n1. Get the code: https://github.com/NBAJASPER/nba-jasper-bot\n2. Deploy free on a Node panel (e.g. Bot-Hosting) or run the pairing server: npm run pair\n3. Enter your number, get a pairing code, link in WhatsApp — bot online, no Session ID.\n\nFull guide is in the README.`)),
  cmd('tutorial', ['guide', 'howto'], 'GENERAL', 'How to use this bot', async (ctx) =>
    ctx.reply(`📖 *Tutorial*\n• ${ctx.prefix}menu — every command in one straight list\n• ${ctx.prefix}order — buy store services step by step\n• ${ctx.prefix}premium — premium features + OPay payment\n• ${ctx.prefix}daily — free coins every day\n• Pairing: open the pairing page, enter your number, enter the code in WhatsApp → Linked devices → Link with phone number. Done!`)),
  cmd('faq', ['faqs'], 'GENERAL', 'Frequently asked questions', async (ctx) =>
    ctx.reply(`❓ *FAQ*\n• Is the bot free? Yes — premium adds extra features.\n• How do I pair? Number → code → WhatsApp Linked devices. No Session ID.\n• How do I buy premium? .premium (OPay ₦1,000/30 days).\n• Is sensitivity a hack? No — account-safe tuning, no login, no guaranteed headshot rate.\n• Store orders? .order or WhatsApp ${config.store.whatsapp}`)),
  cmd('changelog', ['updates'], 'GENERAL', 'Bot changelog', async (ctx) =>
    ctx.reply(`📝 *${config.botName} Changelog*\nv3.0.0 — 320+ commands: anime reactions, animals, maker, audio effects, economy+, AI tools, media search\nv2.1.0 — Premium edition (OPay, activation codes)\nv2.0.0 — Banner menu, pairing server, store orders, group protection\nv1.0.0 — First release, 60 commands`)),
  cmd('groupid', ['gid'], 'GENERAL', 'Group/chat ID', async (ctx) =>
    ctx.reply(ctx.isGroup ? `👥 Group JID: ${ctx.jid}` : `💬 Chat JID: ${ctx.jid}\n(Use in a group to get the group ID.)`)),
  cmd('botinfo', ['about'], 'GENERAL', 'About this bot', async (ctx) => {
    const { allCommands, categories } = await import('./index.js');
    return ctx.reply(`🤖 *${ctx.settings.botName || config.botName}*\n👑 Owner: ${config.ownerName}\n📜 Commands: *${allCommands.length}* in ${categories.length} categories\n⏱️ Uptime: ${formatUptime(Date.now() - ctx.startedAt)}\n🎮 Store: ${config.store.website}\nType ${ctx.prefix}menu to explore.`);
  }),
  cmd('commandcount', ['cmdcount', 'totalcommands'], 'GENERAL', 'Total command count', async (ctx) => {
    const { allCommands, registry, categories } = await import('./index.js');
    return ctx.reply(`📜 *${allCommands.length} commands* (${registry.size} names including aliases) in ${categories.length} categories.\nType ${ctx.prefix}menu to see them all.`);
  }),
  cmd('privacy', ['terms'], 'GENERAL', 'Privacy and terms', async (ctx) =>
    ctx.reply(`🔐 *Privacy & Terms*\n• This is an unofficial bot. Using it can risk a WhatsApp ban — use a spare number first.\n• The pairing server operator hosts paired sessions; only pair on a site you trust.\n• Never share your pairing code, session files, or passwords.\n• Store services are account-safe: no hacks, no account login, no guaranteed headshot rate.`)),
];
