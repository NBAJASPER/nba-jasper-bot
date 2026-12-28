import { config } from '../config.js';

const s = config.store;

export const storeMenu = () => `🎮 *${s.name}* 🔥

Reply with number or command:
1️⃣ Sensitivity Setup — ₦5,000  (.sensitivity)
2️⃣ Rank Up Deal — ₦50/star  (.rank)
3️⃣ Diamond Top-Up by UID  (.diamonds)
4️⃣ Cheap Data & Airtime  (.data)
5️⃣ Gaming Gear / Power Bank  (.gear)
6️⃣ Website Creation — from ₦10,000  (.website)
7️⃣ Payment Account  (.pay)

📲 WhatsApp: ${s.whatsapp}
🌐 ${s.website}
🎵 TikTok: ${s.tiktok}`;

export const sensitivityText = () => `🎯 *Sensitivity Setup — Headshot Tuned*
💰 Price: *₦5,000*

Sensitivity wey we tune for your phone + your play style, to improve your headshots. Account-safe, no hack, no login needed.

⚠️ We no dey guarantee any headshot rate — na tuning + your practice go do the work.

To order: message us for WhatsApp ${s.whatsapp} or pay and send proof.
🌐 ${s.website}`;

export const rankText = () => `🏆 *Rank Up Deal*
💰 *₦50 per star*
⭐ Heroic 30 → 40 stars: *₦500*
⭐ 100 stars upward: *₦100 per star*

We squad up with you push reach any rank: Bronze → Grandmaster. No account login, account-safe ✅

To order: send your current rank + target rank for WhatsApp ${s.whatsapp}`;

export const diamondsText = () => `💎 *Free Fire Diamond Top-Up by UID*

Send your UID + the pack wey you want, pay by transfer, we top up for you sharp sharp.

Example packs (confirm current price for WhatsApp before you pay, price fit change):
• 110 💎 • 231 💎 • 583 💎 • 1,188 💎 • 2,420 💎
• Level Up Packages also dey

📲 Order: WhatsApp ${s.whatsapp}
🌐 ${s.website}`;

export const dataText = () => `📶 *Cheap Data & Airtime — All Networks*

*MTN* (30 days): 1GB ₦500 · 2GB ₦900 · 5GB ₦1,850
*Airtel* (30 days): 2GB ₦900 · 5GB ₦2,150
*Glo*: 1GB ₦300 · 2.5GB ₦480
*9mobile*: 1GB ₦550
Discounted airtime for all networks too.

💳 Data payment: ${config.payments.data.bank} *${config.payments.data.number}* (${config.payments.data.name})
Send proof + number + network + plan for WhatsApp ${s.whatsapp}, we credit you.
Price fit change — confirm before you pay.`;

export const gearText = () => `🎧 *Gaming Gear*
🔋 20,000mAh Power Bank — *₦10,000* (other sizes/brands dey, just ask)
❄️ Phone coolers · 🎮 Triggers · 🧤 Thumb sleeves
🎧 Earbuds & headsets · 📱 Stands & grips

See full catalog + prices:
🌐 ${s.website}
📲 Order for WhatsApp ${s.whatsapp}`;

export const websiteText = () => `🌐 *Website Creation — Promo reach February 1st!*

• Landing page (1 page) — from *₦10,000*
• Business website (3–5 pages) — from *₦30,000*
• Online store — from *₦60,000*

Mobile-friendly, WhatsApp ordering, your products/prices/payment details inside. Final price depend on pages/features — we go quote you exact price before you pay.

📲 Describe wetin you want: WhatsApp ${s.whatsapp}`;

export const payText = () => {
  const lines = config.payments.general.map((p) => `🏦 ${p.bank}: *${p.number}*\n     Name: ${p.name}`).join('\n');
  return `💳 *Payment Accounts — ${s.name}*

${lines}

📶 *Data payment only:*
🏦 ${config.payments.data.bank}: *${config.payments.data.number}*
     Name: ${config.payments.data.name}

After payment, send proof for WhatsApp ${s.whatsapp} ✅`;
};
