import { startOrder, cancelOrder, lastOrder, orderSummary, pendingOrders } from '../lib/orders.js';

const cmd = (name, aliases, desc, run) => ({ name, aliases, category: 'STORE', desc, run });

export default [
  cmd('order', ['buyservice', 'checkout'], 'Guided store order flow: .order or .order sensitivity', async (ctx) => ctx.reply(startOrder((ctx.orderKey || ctx.sender), ctx.text))),
  cmd('cancelorder', [], 'Cancel current order flow', async (ctx) =>
    ctx.reply(cancelOrder((ctx.orderKey || ctx.sender)) ? '❌ Order cancelled.' : 'You have no order in progress. Type .order to start.')),
  cmd('myorder', ['lastorder'], 'Show your last order', async (ctx) => {
    if (pendingOrders.has((ctx.orderKey || ctx.sender))) return ctx.reply('🛒 You have an order in progress — reply to the last question, or type .cancelorder.');
    const order = lastOrder((ctx.orderKey || ctx.sender));
    return ctx.reply(order ? orderSummary(order) : 'You have no saved order yet. Type .order to start.');
  }),
];
