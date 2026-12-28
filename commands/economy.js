import { economyOf, userProfile, isPremium, loadSettings, saveSettings } from '../lib/settings.js';
import { pick, numberOf, targetJids } from '../lib/utils.js';

const cmd = (name, aliases, desc, run) => ({ name, aliases, category: 'ECONOMY', desc, run });

export const SHOP = [
  { id: 'badge', name: '🏅 Pro Badge', price: 500 },
  { id: 'frame', name: '🖼️ Neon Frame', price: 800 },
  { id: 'title', name: '👑 Headshot King Title', price: 1500 },
  { id: 'boost', name: '🚀 XP Boost (24h)', price: 1000 },
  { id: 'pet', name: '🐺 Cyber Wolf Pet', price: 2500 },
  { id: 'crown', name: '💎 Diamond Crown', price: 5000 },
];

const jobs = [
  'You coached a squad to Heroic', 'You tuned sensitivities all day',
  'You sold gaming gear at the store', 'You streamed a Booyah match',
  'You fixed phones at the tech shop', 'You delivered data top-ups',
];

export default [
  cmd('shop', ['storeitems'], 'Coin shop', async (ctx) =>
    ctx.reply(`🛍️ *Coin Shop*\n${SHOP.map((i) => `• ${i.name} — *${i.price} coins*  (.buy ${i.id})`).join('\n')}\n\nEarn coins: .daily · .work · games`)),
  cmd('buy', [], 'Buy a shop item', async (ctx) => {
    const item = SHOP.find((i) => i.id === (ctx.args[0] || '').toLowerCase());
    if (!item) return ctx.reply('Usage: .buy badge — see .shop for items.');
    const eco = economyOf(ctx.sender);
    if (eco.inventory.includes(item.id)) return ctx.reply(`You already own ${item.name}.`);
    if (eco.balance < item.price) return ctx.reply(`💰 You need *${item.price} coins* but you have *${eco.balance}*. Earn more with .daily and .work.`);
    eco.balance -= item.price;
    eco.inventory.push(item.id);
    saveSettings();
    return ctx.reply(`✅ You bought ${item.name}! Balance: *${eco.balance} coins*`);
  }),
  cmd('inventory', ['inv', 'items'], 'Your items', async (ctx) => {
    const eco = economyOf(ctx.sender);
    if (!eco.inventory.length) return ctx.reply('🎒 Your inventory is empty. See .shop');
    const names = eco.inventory.map((id) => SHOP.find((i) => i.id === id)?.name || id);
    return ctx.reply(`🎒 *Your Inventory*\n${names.map((n) => `• ${n}`).join('\n')}`);
  }),
  cmd('work', ['job'], 'Work to earn coins', async (ctx) => {
    const eco = economyOf(ctx.sender);
    const now = Date.now();
    if (now - (eco.lastWork || 0) < 3600000) return ctx.reply('⏳ Rest a bit — you can work again in under an hour.');
    const pay = 50 + Math.floor(Math.random() * 151);
    eco.lastWork = now;
    eco.balance += pay;
    saveSettings();
    return ctx.reply(`💼 ${pick(jobs)} and earned *${pay} coins*!\nBalance: *${eco.balance} coins*`);
  }),
  cmd('transfer', ['sendcoins', 'give'], 'Send coins to a user', async (ctx) => {
    const [target] = targetJids(ctx);
    const amount = parseInt(ctx.args.find((a) => /^\d+$/.test(a)) || '', 10);
    if (!target || !amount || amount <= 0) return ctx.reply('Usage: .transfer @user 100');
    if (target === ctx.sender) return ctx.reply('You cannot send coins to yourself.');
    const from = economyOf(ctx.sender);
    if (from.balance < amount) return ctx.reply(`💰 You only have *${from.balance} coins*.`);
    from.balance -= amount;
    economyOf(target).balance += amount;
    saveSettings();
    return ctx.reply(`✅ Sent *${amount} coins* to @${numberOf(target)}. Your balance: *${from.balance} coins*`, { mentions: [target] });
  }),
  cmd('leaderboard', ['lb', 'top'], 'Top coin holders', async (ctx) => {
    const rows = Object.entries(loadSettings().economy)
      .sort((a, b) => (b[1].balance || 0) - (a[1].balance || 0)).slice(0, 10);
    if (!rows.length) return ctx.reply('🏆 No one has coins yet. Claim .daily to start!');
    const mentions = rows.map(([jid]) => jid);
    return ctx.reply(`🏆 *Leaderboard*\n${rows.map(([jid, e], i) => `${i + 1}. @${numberOf(jid)} — *${e.balance || 0} coins*`).join('\n')}`, { mentions });
  }),
  cmd('profile', ['level', 'rankprofile', 'me'], 'Your level and profile', async (ctx) => {
    const u = userProfile(ctx.sender);
    const eco = economyOf(ctx.sender);
    const nextXp = Math.pow(u.level, 2) * 100;
    return ctx.reply(`👤 *Profile* @${numberOf(ctx.sender)}
⭐ Level: *${u.level}*  ·  XP: *${u.xp}/${nextXp}*
💰 Coins: *${eco.balance}*
🎒 Items: *${eco.inventory.length}*
👑 Premium: *${isPremium(ctx.sender) || ctx.isOwner ? 'YES' : 'No'}*
🤖 Commands used: *${u.commands}*`, { mentions: [ctx.sender] });
  }),
];
