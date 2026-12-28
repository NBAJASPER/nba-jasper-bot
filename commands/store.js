import { storeMenu, sensitivityText, rankText, diamondsText, dataText, gearText, websiteText, payText } from '../lib/store.js';

const cmd = (name, aliases, desc, run) => ({ name, aliases, category: 'STORE', desc, run });

export default [
  cmd('store', ['shop', 'catalog'], 'Store menu + prices', async (ctx) => ctx.reply(storeMenu())),
  cmd('sensitivity', ['sensi', 'sens'], 'Sensitivity setup ₦5,000', async (ctx) => ctx.reply(sensitivityText())),
  cmd('rank', ['rankup'], 'Rank Up Deal ₦50/star', async (ctx) => ctx.reply(rankText())),
  cmd('diamonds', ['dm', 'diamond', 'topup'], 'Diamond top-up by UID', async (ctx) => ctx.reply(diamondsText())),
  cmd('data', ['airtime'], 'Cheap data & airtime prices', async (ctx) => ctx.reply(dataText())),
  cmd('gear', ['powerbank', 'products'], 'Gaming gear / power bank', async (ctx) => ctx.reply(gearText())),
  cmd('website', ['web', 'site'], 'Website creation promo', async (ctx) => ctx.reply(websiteText())),
  cmd('pay', ['account', 'payment', 'bank'], 'Payment account numbers', async (ctx) => ctx.reply(payText())),
];
