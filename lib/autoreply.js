import { config } from '../config.js';
import { sensitivityText, rankText, diamondsText, dataText, payText, storeMenu } from './store.js';

const rules = [
  { test: /\b(sensitivity|sensi|headshot)\b/i, reply: () => sensitivityText() },
  { test: /\b(rank|heroic|grandmaster|stars?)\b/i, reply: () => rankText() },
  { test: /\b(diamonds?|top ?up|uid)\b/i, reply: () => diamondsText() },
  { test: /\b(data|airtime|mtn|glo|airtel|9mobile)\b/i, reply: () => dataText() },
  { test: /\b(account|payment|pay|transfer|bank|opay|palmpay|moniepoint)\b/i, reply: () => payText() },
  { test: /\b(price|prices|how much|cost|store|shop|buy|order)\b/i, reply: () => storeMenu() },
  { test: /^(hi|hello|hey|good (morning|afternoon|evening))\b/i,
    reply: () => `👋 Hello! Welcome to *${config.store.name}* 🎮\nType .menu to see commands, .store for prices, or .order to place an order.\n🌐 ${config.store.website}` },
];

export function autoReplyFor(text) {
  for (const rule of rules) if (rule.test.test(text)) return rule.reply();
  return null;
}
