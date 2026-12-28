import { config } from '../config.js';
import { formatUptime } from '../lib/utils.js';
import general from './general.js';
import store from './store.js';
import group from './group.js';
import fun from './fun.js';
import tools from './tools.js';
import owner from './owner.js';

export const allCommands = [...general, ...store, ...group, ...fun, ...tools, ...owner];

export const registry = new Map();
for (const c of allCommands) {
  registry.set(c.name, c);
  for (const a of c.aliases || []) registry.set(a, c);
}

export const categories = [...new Set(allCommands.map((c) => c.category))];

const categoryEmoji = {
  GENERAL: '📜', STORE: '🎮', GROUP: '👥', FUN: '🎯', GAMES: '🕹️',
  ANIMALS: '🐾', ANIME: '🌸', ECONOMY: '💰', TOOLS: '🛠️', AI: '🤖', MEDIA: '📥', OWNER: '👑',
};

export function menuText(startedAt, mode) {
  const p = config.prefix;
  const lines = categories.map((cat, i) => {
    const count = allCommands.filter((c) => c.category === cat).length;
    return `║ *${i + 1}* ➣ ${categoryEmoji[cat] || '•'} ${cat} (${count})`;
  });
  return `╔════════◇◆◇═══════╗
├ *🎮🔥 ${config.botName} 🔥🎮*
├▢ 👑 Owner: *${config.ownerName}*
├▢ ⏱️ Uptime: *${formatUptime(Date.now() - startedAt)}*
├▢ 🔖 Mode: *${mode}*
├▢ 📚 Commands: *${allCommands.length}*
├▢ 🌐 Store: ${config.store.website}
╚════════◇◆◇═══════╝

╔═══════════════╗
  📜 *MENU LIST*
╠───────────────╣
${lines.join('\n')}
╚═══════════════╝

💬 *Reply with number 1-${categories.length} to open category*
Or type a command directly, e.g. ${p}store · ${p}ping · ${p}data

> ${config.store.name} 🤖`;
}

export function categoryText(index) {
  const cat = categories[index];
  if (!cat) return null;
  const p = config.prefix;
  const items = allCommands
    .filter((c) => c.category === cat)
    .map((c) => `│  • ${p}${c.name}${c.aliases?.length ? ` (${c.aliases.map((a) => p + a).join(', ')})` : ''} — ${c.desc}`)
    .join('\n');
  return `╭─〔 ${categoryEmoji[cat] || ''} *${cat}* 〕\n${items}\n╰━━━━━━━━━━━━\nType ${p}menu to go back.`;
}
