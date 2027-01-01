import { config } from '../config.js';

const s = config.store;

export const storeMenu = () => `🎮 *${s.name}* 🔥

🎯 Medium Sensitivity + Tweak — ₦2,000 · High — ₦7,000  (.sensitivity)
🏆 Rank Up Deal — ₦50/star  (.rank)
💎 Diamond Top-Up by UID  (.diamonds)
📶 Cheap Data & Airtime  (.data)
🎧 Gaming Gear / Power Bank  (.gear)
🌐 Website Creation — from ₦10,000  (.website)
💳 Payment Account  (.pay)
🛒 Guided order  (.order)

📲 WhatsApp: ${s.whatsapp}
🌐 ${s.website}
🎵 TikTok: ${s.tiktok}`;

export const sensitivityText = () => `🎯 *Sensitivity Setup — Headshot Tuned*
💰 Medium Sensitivity + Tweak: *₦2,000* (served with NBA JASPER BOT premium .tweak after payment)
💰 High Sensitivity: *₦7,000* (given personally by NBA)

Sensitivity tuned for your phone and your play style, to improve your headshots. Account-safe, no hacks, no login needed.

⚠️ We do not guarantee any headshot rate — the tuning plus your practice will do the work.

To order: message us on WhatsApp ${s.whatsapp} or pay and send proof.
🌐 ${s.website}`;

export const rankText = () => `🏆 *Rank Up Deal*
💰 *₦50 per star*
⭐ Heroic 30 → 40 stars: *₦500*
⭐ 100 stars upward: *₦100 per star*

We squad up with you and push to any rank: Bronze → Grandmaster. No account login, account-safe ✅

To order: send your current rank and target rank on WhatsApp ${s.whatsapp}`;

export const diamondsText = () => `💎 *Free Fire Diamond Top-Up by UID*

Send your UID and the pack you want, pay by transfer, and we will top up for you quickly.

Packs (confirm on WhatsApp before you pay, prices can change):
• 110 💎 — ₦1,471 · 231 💎 — ₦2,942 · 583 💎 — ₦7,355
• 1,188 💎 — ₦14,710 · 2,420 💎 — ₦29,420
• Level Up Packages are also available
Double-check your UID and in-game name before paying.

📲 Order: WhatsApp ${s.whatsapp}
🌐 ${s.website}`;

export const dataText = () => `📶 *Cheap Data & Airtime — All Networks*

*MTN* (30 days): 1GB ₦500 · 2GB ₦900 · 5GB ₦1,850
*Airtel* (30 days): 2GB ₦900 · 5GB ₦2,150
*Glo*: 1GB ₦300 · 2.5GB ₦480
*9mobile*: 1GB ₦550
Discounted airtime for all networks too.

💳 Data payment: ${config.payments.data.bank} *${config.payments.data.number}* (${config.payments.data.name})
Send proof, number, network and plan on WhatsApp ${s.whatsapp}, and we will credit you.
Prices can change — confirm before you pay.`;

export const gearText = () => `🎧 *Gaming Gear*
🔋 20,000mAh Power Bank — *₦10,000* (other sizes/brands available, just ask)
❄️ Phone coolers · 🎮 Triggers · 🧤 Thumb sleeves
🎧 Earbuds & headsets · 📱 Stands & grips

See full catalog + prices:
🌐 ${s.website}
📲 Order on WhatsApp ${s.whatsapp}`;

export const websiteText = () => `🌐 *Website Creation — Promo until 1 February 2027!*

• Landing page (1 page) — *₦10,000*
• Business website (3–5 pages) — *₦30,000*
• Online store — *₦60,000*

Mobile-friendly, WhatsApp ordering, with your products, prices and payment details included. The final price depends on pages and features — we will quote you the exact price before you pay.

📲 Describe what you want: WhatsApp ${s.whatsapp}`;

export const payText = () => {
  const lines = config.payments.general.map((p) => `🏦 ${p.bank}: *${p.number}*\n     Name: ${p.name}`).join('\n');
  return `💳 *Payment Accounts — ${s.name}*

${lines}

📶 *Data payment only:*
🏦 ${config.payments.data.bank}: *${config.payments.data.number}*
     Name: ${config.payments.data.name}

After payment, send proof on WhatsApp ${s.whatsapp} ✅`;
};
