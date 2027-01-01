// NBA JASPER BOT V4 batch 2 — daily usefulness, text/static only.
// Pure helpers: no socket/session/handler access, no network, no new deps.
import { randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { clean, parseAmount, naira, pick, DATA_PRICES, DIAMOND_PRICES, payDetailsText } from './v4daily.js';

const wa = () => config.store.whatsapp;
const site = () => config.store.website;
export const validPhone = (s) => /^(234\d{10}|0\d{10})$/.test(String(s || '').replace(/\D/g, ''));
const phone = (s) => String(s || '').replace(/\D/g, '');

// ---------- Store / data ----------
const PRODUCTS = {
  powerbank: ['20,000mAh Power Bank', '₦10,000', 'Charge your phone through long gaming sessions. Other sizes/brands available — ask first.'],
  cooler: ['Phone Cooler', 'confirm current price', 'Helps reduce phone heat during long Free Fire sessions.'],
  trigger: ['Gaming Triggers', 'confirm current price', 'Extra finger control for shooting and movement.'],
  triggers: ['Gaming Triggers', 'confirm current price', 'Extra finger control for shooting and movement.'],
  sleeves: ['Thumb Sleeves', 'confirm current price', 'Smoother thumb movement and less screen sweat.'],
  earbuds: ['Gaming Earbuds', 'confirm current price', 'Hear footsteps and voice chat more clearly.'],
  headset: ['Gaming Headset', 'confirm current price', 'Clear game sound and microphone for squad play.'],
  stand: ['Phone Stand', 'confirm current price', 'Stable angle for gaming, streaming and videos.'],
  grip: ['Phone Grip', 'confirm current price', 'More comfortable hold for long matches.'],
};
export function productsText() {
  return `🎧 *Gaming Gear — ${config.store.name}*\n🔋 20,000mAh Power Bank — *₦10,000*\n❄️ Phone coolers · 🎮 Triggers · 🧤 Thumb sleeves\n🎧 Earbuds & headsets · 📱 Stands & grips\n\nOther sizes/brands available — confirm current price and availability before you pay.\nDetail: .product powerbank\n🌐 ${site()}\n📲 WhatsApp: ${wa()}`;
}
export function productText(name = '') {
  const key = clean(name, 40).toLowerCase().replace(/[^a-z0-9]/g, '');
  const hit = PRODUCTS[key];
  if (!hit) return `🛍️ Usage: .product powerbank\nAvailable details: ${Object.keys(PRODUCTS).filter((k) => k !== 'triggers').join(' · ')}\nFull catalog: .products`;
  return `🛍️ *${hit[0]}*\n💰 Price: *${hit[1]}*\n${hit[2]}\n\nOrder: .order or WhatsApp ${wa()}\nConfirm availability before you pay.`;
}
export function servicesText() {
  return `🛠️ *Services — ${config.store.name}*\n🎯 Medium Sensitivity + Tweak — ₦2,000\n🎯 High Sensitivity — ₦7,000 (given personally by NBA)\n🏆 Rank Up — ₦50/star, squad play, no login\n💎 Diamonds by UID — from ₦1,471\n📶 Cheap data/airtime — data from ₦300\n🌐 Website creation — promo from ₦10,000 to 1 Feb 2027\n🤖 WhatsApp/Telegram/Discord bot service — .botservice\n\nPrices: .prices · Order: .order · WhatsApp: ${wa()}`;
}
export function paidText(args = []) {
  const service = clean(args.join(' '), 80);
  return `✅ *I Have Paid${service ? ` — ${service}` : ''}*\nSend this exact format on WhatsApp ${wa()}:\n\n1. Payment screenshot\n2. Service/product you paid for${service ? `: ${service}` : ''}\n3. Number / UID to credit (for data, airtime or diamonds)\n4. Network + plan (for data/airtime)\n\nDelivery starts after payment is confirmed. Do not send your bank password or PIN to anybody.`;
}
export const storeLinkText = () => `🌐 *${config.store.name}*\n${site()}\n📲 Order on WhatsApp: ${wa()}`;
export function faqStoreText() {
  return `❓ *Store FAQs*\n*How do I order?* Use .order or message WhatsApp ${wa()}.\n*Medium vs High sensitivity?* Medium ₦2,000 comes with premium .tweak after payment; High ₦7,000 is given personally by NBA. Both are tuned to improve headshots — no headshot rate is guaranteed.\n*Rank up login?* No login. We squad up with you.\n*Diamonds?* By UID only. Double-check UID and in-game name before paying.\n*Data?* Send proof + number + network + plan after payment.\n*Payment accounts?* .paydetails (data: .paydetails data)`;
}
export function buyAirtimeText(args = []) {
  const network = clean(args[0], 20).toLowerCase();
  const amount = parseAmount(args[1]);
  const number = phone(args[2]);
  const entry = DATA_PRICES[network];
  if (!entry || !amount || amount > 100000 || !validPhone(number)) {
    return '📲 *Buy Airtime*\nUsage: .buyairtime <network> <amount> <number>\nExample: .buyairtime mtn 500 09012345678\nNetworks: MTN · Airtel · Glo · 9mobile\nConfirm the exact amount to pay before you transfer.';
  }
  return `🧾 *Airtime Order Summary*\n📶 Network: *${entry.label}*\n💰 Airtime amount: *${naira(amount)}*\n📱 Number to credit: *${number}*\n\n${payDetailsText('data')}\n\nConfirm the exact amount to pay on WhatsApp ${wa()} before transferring, then send proof + ${number} + ${entry.label} + ${naira(amount)} airtime.`;
}
const PREFIXES = {
  mtn: ['0703','0706','0803','0806','0810','0813','0814','0816','0903','0906','0913','0916','07025','07026','0704'],
  airtel: ['0701','0708','0802','0808','0812','0901','0902','0904','0907','0912'],
  glo: ['0705','0805','0807','0811','0815','0905','0915'],
  '9mobile': ['0809','0817','0818','0908','0909'],
};
export function networkText(raw = '') {
  let n = phone(raw);
  if (n.startsWith('234')) n = `0${n.slice(3)}`;
  if (!/^0\d{10}$/.test(n)) return '📶 Usage: .network 09012345678';
  const hit = Object.entries(PREFIXES).find(([, list]) => list.some((p) => n.startsWith(p)));
  return hit
    ? `📶 *${n}* most likely started as *${DATA_PRICES[hit[0]].label}*.\n⚠️ Number porting means the current network can be different — confirm with the owner before buying data/airtime.`
    : `📶 I cannot identify *${n}* from its prefix. Confirm the network with the owner before buying data/airtime (porting can change it).`;
}
export const dataBalanceText = () =>
  '📶 *Check Data Balance*\nDial on your own phone:\n• All networks (unified code): *323#\n• If your network shows a menu, choose balance/plan info.\nCodes can change by network — the result on your phone is the final word.';
export const airtimeBalanceText = () =>
  '📲 *Check Airtime Balance*\nDial on your own phone:\n• All networks (unified code): *310#\n• Recharge a card: *311*PIN#\nNever share your recharge PIN with anybody.';
export function dataCodeText(network = '') {
  const key = clean(network, 20).toLowerCase();
  if (key && !DATA_PRICES[key]) return '📶 Usage: .datacode mtn\nNetworks: MTN · Airtel · Glo · 9mobile';
  return `📶 *Useful USSD Codes${key ? ` — ${DATA_PRICES[key].label}` : ''}*\n• Airtime balance: *310#\n• Recharge: *311*PIN#\n• Buy data: *312#\n• Data balance/plans: *323#\nDial on your own phone. Menus can differ by network.`;
}
export const proofText = () =>
  `📸 *Payment Proof Format*\nSend on WhatsApp ${wa()}:\n\nProof screenshot + number to credit + network + plan/service\nExample: Proof + 09012345678 + MTN + 1GB\n\nDelivery starts after payment is confirmed. Never send bank password, PIN or OTP.`;
export function dataFaqText() {
  return `❓ *Data FAQs*\n*Wrong number?* Check the number before paying — data sent to a wrong number may not be reversible.\n*Delayed?* Send proof + number + network + plan so it can be checked.\n*SME/gifting?* Plan type and validity are confirmed before payment; do not assume every plan works the same way.\n*Prices?* .dataprices — confirm before you pay, prices can change.\n*Order:* .buydata mtn 1gb 09012345678`;
}
export function buyDiamondsText(args = []) {
  const pack = Math.floor(Number(String(args[0] || '').replace(/\D/g, '')));
  const uid = phone(args[1]);
  const hit = DIAMOND_PRICES.find(([d]) => d === pack);
  if (!hit || !(uid.length >= 8 && uid.length <= 12)) {
    return `💎 *Buy Diamonds by UID*\nUsage: .buydiamonds <pack> <uid>\nExample: .buydiamonds 110 1234567890\nPacks: ${DIAMOND_PRICES.map(([d, p]) => `${d}💎 ${naira(p)}`).join(' · ')}`;
  }
  return `🧾 *Diamond Order Summary*\n💎 Pack: *${hit[0]} diamonds*\n🆔 UID: *${uid}*\n💰 Price: *${naira(hit[1])}*\n\nDouble-check your UID and in-game name before paying.\n${payDetailsText()}\n\nSend proof + ${uid} + ${hit[0]} diamonds on WhatsApp ${wa()}.`;
}
export function rankCalcText(args = []) {
  // .rankcalc 30 40  OR  .rankcalc 10
  const nums = args.map((a) => Math.floor(Number(String(a).replace(/\D/g, '')))).filter((n) => n > 0);
  let stars = null;
  if (nums.length >= 2 && nums[1] > nums[0]) stars = nums[1] - nums[0];
  else if (nums.length === 1) stars = nums[0];
  if (!stars || stars > 1000) return '⭐ Usage: .rankcalc 30 40\nOr: .rankcalc 10  (number of stars)';
  const price = stars === 10 ? 500 : stars >= 100 ? stars * 100 : stars * 50;
  return `🏆 *Rank Calculator*\n⭐ Stars needed: *${stars}*\n💰 Price: *${naira(price)}*\n(Heroic 30→40 special: ₦500 · 100+ stars: ₦100/star)\nSquad play only — no account login ✅\nOrder: .rankup or WhatsApp ${wa()}`;
}
export function priceListText(text = '') {
  const items = String(text || '').split(/[,;\n]/).map((x) => clean(x, 80)).filter(Boolean).slice(0, 30);
  if (!items.length) return '🧾 Usage: .pricelist MTN 1GB 500, MTN 2GB 900, Glo 1GB 300';
  const lines = items.map((item) => {
    const m = item.match(/^(.*?)\s+(\d[\d,]*)$/);
    return m ? `• ${clean(m[1], 60)} — *${naira(parseAmount(m[2]))}*` : `• ${item}`;
  });
  return `💰 *Price List*\n${lines.join('\n')}\n\nConfirm availability before you pay.`;
}
export function hashtagsText(text = '') {
  const words = clean(text, 100).replace(/[^a-z0-9 ]/gi, '').split(/\s+/).filter(Boolean).slice(0, 6);
  const base = words.length ? words : ['freefire', 'nigeria'];
  const tags = [...base.map((w) => `#${w}`), '#NBAJasperTech', '#Nigeria', '#FYP', '#WhatsAppBot'];
  return `#️⃣ ${[...new Set(tags)].join(' ')}`;
}

// ---------- Free Fire ----------
export function clanNameText(style = '') {
  const styles = {
    pro: ['Booyah Empire [BE]', 'Silent Zone [SZ]', 'Headshot Union [HU]', 'Clutch Kings [CK]'],
    dark: ['Shadow Covenant [SC]', 'Night Reapers [NR]', 'Black Zone [BZ]', 'Crimson Wolves [CW]'],
    nigerian: ['Naija Booyah [NB]', 'Lagos Legends [LL]', 'Osogbo Snipers [OS]', 'Area Clutch [AC]'],
    funny: ['WiFi Warriors [WW]', 'Ping Don Cast [PC]', 'Gloo Mechanics [GM]', 'Last Zone Landlords [LZ]'],
  };
  const key = clean(style, 20).toLowerCase();
  const list = styles[key] || [...styles.pro, ...styles.nigerian];
  return `🛡️ *Clan Name + Tag Ideas${styles[key] ? ` — ${key}` : ''}*\n${list.map((v) => `• ${v}`).join('\n')}\nStyles: .clanname pro · dark · nigerian · funny`;
}
export function ffComboText(style = '') {
  const combos = {
    rusher: 'Rusher: movement skill + close-range damage skill + HP/energy support. Play short fights, use gloo walls to reset.',
    sniper: 'Sniper: accuracy/armour-penetration style skills + movement for repositioning. Take one shot, move, do not stay exposed.',
    support: 'Support: healing/revive-focused skills + utility. Stay near your squad and carry meds and gloo walls.',
    rank: 'Ranked: balanced survival skills — movement, HP and utility. Avoid early hot-drop fights when pushing rank.',
    '1v1': '1v1: close-range damage + movement. Master one shotgun/SMG and your drag timing in training.',
  };
  const key = clean(style, 20).toLowerCase();
  return `🎮 *FF Combo Ideas*\n${combos[key] || Object.values(combos).join('\n')}\n\nCharacter balance changes with updates — test combos in training before ranked. Personal setup: premium .tweak`;
}
const WEAPONS = {
  mp40: 'Close range SMG. Spray chest-to-head, short bursts past mid range, pair with a longer-range gun.',
  m1887: 'Close range shotgun. One clean drag matters — peek, shoot, cover. Do not rush open ground with it.',
  m1014: 'Close range shotgun. Fast follow-up shots; keep moving between shots.',
  ump: 'SMG with steadier control. Good for mid-close fights and beginners learning drag.',
  woodpecker: 'Marksman rifle. Tap-fire at range, aim upper chest/head, reposition after shots.',
  awm: 'Sniper rifle. Long range only; take the shot and move before enemies push your position.',
  scar: 'Assault rifle. Balanced mid range; burst fire to control recoil.',
  ak47: 'Assault rifle. High damage, stronger recoil — burst and drag gently.',
  'desert eagle': 'Pistol with high damage. One-tap practice in training; carry as a finisher.',
};
export function ffWeaponText(gun = '') {
  const key = clean(gun, 30).toLowerCase();
  if (!WEAPONS[key]) return `🔫 Usage: .ffweapon mp40\nGuides: ${Object.keys(WEAPONS).join(' · ')}`;
  return `🔫 *${key.toUpperCase()}*\n${WEAPONS[key]}\n\nLegit practice only — no hacks or config. Sensitivity help: .sensitivity`;
}
const MAPS = {
  bermuda: 'Land safe when pushing rank, loot fast, rotate early to zone edge, avoid staying in open fields.',
  purgatory: 'Use houses and high ground, watch bridges/crossings, rotate before the zone forces you out.',
  kalahari: 'Long sightlines — carry a marksman/AR, use cover between rotations, avoid open sand.',
  alpine: 'Play buildings and ridges, listen for vehicles, keep gloo walls for open crossings.',
  neoterra: 'Use vertical cover and close fights; clear corners before looting.',
};
export function ffMapText(map = '') {
  const key = clean(map, 30).toLowerCase();
  if (!MAPS[key]) return `🗺️ Usage: .ffmap bermuda\nMaps: ${Object.keys(MAPS).join(' · ')}`;
  return `🗺️ *${key[0].toUpperCase()}${key.slice(1)} Tips*\n${MAPS[key]}\n\nEnd-zone habit: heal early, keep 2+ gloo walls, and do not chase kills outside zone.`;
}
const FF_QUIZ = [
  ['How many players start a classic Battle Royale match?', ['40', '50', '60', '100'], 'b'],
  ['What does “Booyah” mean in Free Fire?', ['First blood', 'Winning the match', 'Headshot', 'Revive'], 'b'],
  ['Which item blocks enemy shots as a wall?', ['Gloo wall', 'Med kit', 'Inhaler', 'Repair kit'], 'a'],
  ['Best habit after taking a sniper shot?', ['Stay still', 'Reposition', 'Jump repeatedly', 'Drop your gun'], 'b'],
  ['What should you check before paying for diamonds?', ['UID and in-game name', 'Your password', 'Your OTP', 'Nothing'], 'a'],
  ['Which range suits the M1887 best?', ['Long', 'Mid', 'Close', 'Any range equally'], 'c'],
];
const ffQuizState = new Map();
export function ffQuizText(sender, answerRaw = '') {
  const answer = clean(answerRaw, 5).toLowerCase();
  if (/^[a-d]$/.test(answer)) {
    const pending = ffQuizState.get(sender);
    if (!pending) return '🎮 No FF quiz waiting. Start: .ffquiz';
    ffQuizState.delete(sender);
    return answer === pending ? '✅ Correct! Next: .ffquiz' : `❌ Correct answer was *${pending.toUpperCase()}*. Try again: .ffquiz`;
  }
  const [q, options, correct] = pick(FF_QUIZ);
  if (ffQuizState.size > 5000) ffQuizState.clear();
  ffQuizState.set(sender, correct);
  return `🎮 *Free Fire Quiz*\n${q}\n\n${options.map((o, i) => `${'ABCD'[i]}) ${o}`).join('\n')}\n\nAnswer: .ffquiz a/b/c/d`;
}
export function ffSettingsText() {
  return '⚙️ *Legit FF Settings Checklist*\n• Graphics: Smooth + highest stable frame rate\n• Sensitivity: start general 90–100, adjust by 2–3 points after training\n• Shooting button: about 50–56%, placed where your thumb rests naturally\n• Close background apps; turn off battery saver in ranked\n• Stable network beats any setting\n\nPersonal phone-tier setup: premium .tweak <your phone>\nTuned to improve headshots — no rate guaranteed.';
}
export function hudText(style = '') {
  const key = clean(style, 20).toLowerCase();
  const tips = {
    rusher: 'Rusher HUD: big fire button low-right, jump/crouch reachable without covering aim, gloo wall near left thumb.',
    sniper: 'Sniper HUD: scope button clear of fire button, smaller buttons for precise taps, keep screen centre clean.',
    support: 'Support HUD: med/revive buttons easy to reach, gloo wall prominent, minimap visible.',
  };
  return `🎛️ *HUD Layout Tips*\n${tips[key] || Object.values(tips).join('\n')}\n\nChange one button at a time and test in training before ranked.`;
}
export function customRoomText(mode = '') {
  const m = clean(mode, 30) || '1v1';
  return `🏟️ *Custom Room — ${m}*\nMode: ${m}\nRules:\n• No hacks, config or panel — instant disqualification\n• No teaming outside the agreed format\n• Screenshot result after the match\n• Admin decision is final on disputes\n• Be ready 5 minutes before start\n\nCopy, edit the mode/map, and post in your group.`;
}
export function tournamentText(args = []) {
  const count = Math.floor(Number(args[0]));
  const names = args.slice(1).join(' ').split(/[,|]/).map((x) => clean(x, 30)).filter(Boolean).slice(0, 32);
  const n = names.length >= 2 ? names.length : count;
  if (!Number.isInteger(n) || n < 2 || n > 32) return '🏆 Usage: .tournament 8\nOr: .tournament 4 TeamA, TeamB, TeamC, TeamD';
  const teams = names.length >= 2 ? names : Array.from({ length: n }, (_, i) => `Team ${i + 1}`);
  const pairs = [];
  for (let i = 0; i + 1 < teams.length; i += 2) pairs.push(`Match ${pairs.length + 1}: ${teams[i]} vs ${teams[i + 1]}`);
  if (teams.length % 2) pairs.push(`${teams[teams.length - 1]} gets a bye to the next round.`);
  return `🏆 *Tournament Bracket — Round 1*\n${pairs.join('\n')}\n\nWinners screenshot results. No hacks/config — admin decision is final.`;
}

// ---------- Business ----------
export function botServiceText() {
  return `🤖 *Bot Service — NBA JASPER TECH*\nWhatsApp, Telegram and Discord bots for business, groups and daily work.\n\nTell us:\n1. Platform (WhatsApp/Telegram/Discord)\n2. What the bot must do\n3. Your deadline\n\n📲 WhatsApp: ${wa()}\n🌐 ${site()}\nFinal price is quoted after scope is clear — no hidden charges.`;
}
export function businessNameText(keyword = '') {
  const k = clean(keyword, 30).replace(/[^a-z0-9 ]/gi, '').trim();
  if (!k) return '💼 Usage: .businessname tech';
  const cap = k.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  return `💼 *Business Name Ideas — ${k}*\n• ${cap} Hub\n• ${cap} Works\n• Prime ${cap}\n• ${cap} Empire\n• Naija ${cap}\n• ${cap} Studio\n• Swift ${cap}\n• ${cap} Solutions\n\nCheck name availability (CAC/social handles) before printing or registering.`;
}
export function sloganText(business = '') {
  const b = clean(business, 60);
  if (!b) return '✍️ Usage: .slogan NBA JASPER TECH';
  return `✍️ *Slogan Ideas — ${b}*\n• ${b}: quality you can trust.\n• Fast service, no stress — that is ${b}.\n• Built for your daily work.\n• Small price, big value.\n• Your plug for quality and speed.`;
}
export const thankCustomerText = () =>
  '🙏 *Thank You for Your Patronage!*\nYour order means a lot to us. If you are happy with the service, please tell a friend and leave a kind review.\n\nNeed anything else? Message us anytime — we are ready to serve you again. ✅';
export function bioText(style = '') {
  const key = clean(style, 20).toLowerCase();
  const bios = {
    gaming: '🎮 Free Fire player | Headshot mode always | Squad up, Booyah up 🔥',
    business: '💼 Quality service, fast delivery | DM to order | Nigeria 🇳🇬',
    student: '📚 Student | Learning every day | Future loading… ✨',
    tech: '💻 Tech lover | Building digital solutions | NBA JASPER TECH',
  };
  return `📝 *Bio Ideas*\n${bios[key] || Object.entries(bios).map(([k, v]) => `*${k}:* ${v}`).join('\n')}\nStyles: .bio gaming · business · student · tech`;
}

// ---------- School (legitimate help only) ----------
export function schoolHelpText() {
  return `🎓 *School Help*\n• .studyplan maths 14 — study timetable\n• .jambquiz · .waecquiz · .necoquiz · .englishquiz — original practice questions\n• .explain photosynthesis — simple topic explanation\n• .formula speed — common formulas\n• .essayoutline discipline — essay outline guide\n• .examcountdown JAMB 2027-04-01 — days left\n• .admission — admission guidance steps\n• .siweshelp — legitimate SIWES report support\n• .cvoutline · .letter permission — CV and letter formats\n• .mailschool — draft a school email for your review\n\nPractice questions are original — no leaked exam questions, no exam cheating.`;
}
export function admissionText() {
  return `🎓 *Admission Guidance*\n1. Confirm your JAMB subject combination matches your course.\n2. Check your chosen school's official portal for screening/post-UTME dates — do not rely on rumours.\n3. Keep documents ready: JAMB result, O'level, birth certificate, passport photos, state-of-origin where required.\n4. Monitor JAMB CAPS and accept admission only on the official portal.\n5. Never pay anybody who promises admission or asks for your JAMB password/OTP.\n\nTell me your school/course enquiry and I will help you draft questions: .mailschool`;
}
const SCHOOL_QUIZ = {
  neco: [
    ['Mathematics', 'What is the value of 7 × 8?', ['54', '56', '63', '48'], 'b'],
    ['English', 'Choose the synonym of “begin”.', ['End', 'Start', 'Stop', 'Hide'], 'b'],
    ['Biology', 'Which part of the plant makes food?', ['Root', 'Stem', 'Leaf', 'Flower'], 'c'],
    ['Chemistry', 'The pH of a neutral solution is:', ['0', '1', '7', '14'], 'c'],
    ['Physics', 'Which unit measures electric current?', ['Volt', 'Ampere', 'Ohm', 'Watt'], 'b'],
    ['Geography', 'The capital of Nigeria is:', ['Lagos', 'Abuja', 'Kano', 'Ibadan'], 'b'],
  ],
  english: [
    ['Grammar', 'She ___ to school every day.', ['go', 'goes', 'going', 'gone'], 'b'],
    ['Vocabulary', '“Scarce” means:', ['Plenty', 'Rare', 'Cheap', 'Loud'], 'b'],
    ['Grammar', 'Choose the correct plural of “knife”.', ['Knifes', 'Knives', 'Knifees', 'Knive'], 'b'],
    ['Vocabulary', 'The opposite of “transparent” is:', ['Clear', 'Opaque', 'Bright', 'Thin'], 'b'],
    ['Grammar', 'Neither of the boys ___ present.', ['were', 'are', 'was', 'have'], 'c'],
    ['Vocabulary', 'A person who writes poems is a:', ['Poet', 'Editor', 'Actor', 'Singer'], 'a'],
  ],
};
const schoolQuizState = new Map();
export function schoolQuizText(kind, sender, answerRaw = '') {
  const label = kind === 'neco' ? 'NECO' : 'English';
  const answer = clean(answerRaw, 5).toLowerCase();
  if (/^[a-d]$/.test(answer)) {
    const pending = schoolQuizState.get(sender);
    if (!pending || pending.kind !== kind) return `📝 No ${label} question waiting. Start: .${kind}quiz`;
    schoolQuizState.delete(sender);
    return answer === pending.answer
      ? `✅ Correct! Next: .${kind}quiz`
      : `❌ Correct answer was *${pending.answer.toUpperCase()}*. Try another: .${kind}quiz`;
  }
  const [subject, q, options, correct] = pick(SCHOOL_QUIZ[kind]);
  if (schoolQuizState.size > 5000) schoolQuizState.clear();
  schoolQuizState.set(sender, { kind, answer: correct });
  return `📝 *${label} Practice — ${subject}*\n${q}\n\n${options.map((o, i) => `${'ABCD'[i]}) ${o}`).join('\n')}\n\nReply: .${kind}quiz a/b/c/d\n(Original practice questions.)`;
}
export function essayOutlineText(topic = '') {
  const t = clean(topic, 100);
  if (!t) return '✍️ Usage: .essayoutline discipline';
  return `✍️ *Essay Outline — ${t}*\n\n*Introduction:* define the topic and state your main view.\n*Body paragraph 1:* first point + example.\n*Body paragraph 2:* second point + example.\n*Body paragraph 3:* challenge/opposite view + your response.\n*Conclusion:* restate your view and end with a strong final line.\n\nWrite it in your own words — this outline is a guide, not a finished essay to submit as-is.`;
}
const EXPLAIN = {
  photosynthesis: 'Photosynthesis is how green plants make food: they use sunlight, water and carbon dioxide to produce glucose and release oxygen.',
  gravity: 'Gravity is the force that pulls objects toward each other. On Earth it pulls things down toward the ground.',
  fraction: 'A fraction shows part of a whole: the top number (numerator) counts parts taken, the bottom (denominator) shows total equal parts.',
  evaporation: 'Evaporation is when a liquid turns into vapour, usually because of heat — like water drying from clothes in the sun.',
  democracy: 'Democracy is a system where citizens choose their leaders through elections and have protected rights and freedoms.',
  osmosis: 'Osmosis is the movement of water through a semi-permeable membrane from a weaker solution to a stronger one.',
  algebra: 'Algebra uses letters to stand for unknown numbers, so you can write and solve equations like x + 5 = 12.',
  'water cycle': 'The water cycle moves water through evaporation, condensation, precipitation (rain) and collection, again and again.',
};
export function explainText(topic = '') {
  const key = clean(topic, 80).toLowerCase();
  if (!key) return `📚 Usage: .explain photosynthesis\nTopics ready: ${Object.keys(EXPLAIN).join(' · ')}`;
  if (EXPLAIN[key]) return `📚 *${key}*\n${EXPLAIN[key]}\n\nWant practice? .jambquiz · .waecquiz · .studyplan ${key} 7`;
  return `📚 *${clean(topic, 80)}*\nI do not have a ready-made explanation for this topic yet. Break it down like this:\n1. What is the definition?\n2. What is one real-life example?\n3. What question can an examiner ask about it?\n\nTopics ready now: ${Object.keys(EXPLAIN).join(' · ')}`;
}
const FORMULAS = {
  speed: 'Speed = Distance ÷ Time\nDistance = Speed × Time\nTime = Distance ÷ Speed',
  area: 'Rectangle: Length × Width\nTriangle: ½ × Base × Height\nCircle: πr²',
  perimeter: 'Rectangle: 2(Length + Width)\nSquare: 4 × Side\nCircle (circumference): 2πr',
  force: 'Force = Mass × Acceleration (F = ma)',
  density: 'Density = Mass ÷ Volume',
  'simple interest': 'Simple Interest = (Principal × Rate × Time) ÷ 100',
  percentage: 'Percentage = (Part ÷ Whole) × 100',
  ohm: "Ohm's Law: Voltage = Current × Resistance (V = IR)",
  power: 'Power = Work ÷ Time\nElectrical power: P = Voltage × Current',
  volume: 'Cuboid: Length × Width × Height\nCylinder: πr²h\nSphere: 4/3 πr³',
};
export function formulaText(topic = '') {
  const key = clean(topic, 40).toLowerCase();
  if (!FORMULAS[key]) return `🧮 Usage: .formula speed\nTopics: ${Object.keys(FORMULAS).join(' · ')}`;
  return `🧮 *Formula — ${key}*\n${FORMULAS[key]}`;
}
function parseDate(raw) {
  const m = String(raw || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}
const daysTo = (d) => Math.ceil((d.getTime() - Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())) / 86400000);
export function examCountdownText(args = []) {
  const date = parseDate(args[args.length - 1]);
  const exam = clean(args.slice(0, -1).join(' '), 60);
  if (!exam || !date) return '📅 Usage: .examcountdown JAMB 2027-04-01';
  const days = daysTo(date);
  if (days < 0) return `📅 *${exam}* date (${args[args.length - 1]}) has passed. Confirm the official date on the exam body's portal.`;
  return `📅 *${exam} Countdown*\n⏳ *${days} day(s)* left (${args[args.length - 1]})\n\nFocus: one subject daily, weekly timed practice, revise weak topics first.\nPlan: .studyplan <subject> ${Math.min(Math.max(days, 1), 90)}\nConfirm the official exam date on the exam body's portal.`;
}
export function daysUntilText(raw = '') {
  const date = parseDate(raw);
  if (!date) return '📅 Usage: .daysuntil 2027-12-25';
  const days = daysTo(date);
  return days >= 0
    ? `📅 *${days} day(s)* until ${raw}.`
    : `📅 ${raw} was *${Math.abs(days)} day(s)* ago.`;
}
export function siwesHelpText() {
  return `🎓 *SIWES Report Support (Legitimate)*\nI can help with:\n• Report structure and chapter outline\n• Formatting, headings and table of contents\n• Editing your own draft for clarity\n• Logbook guidance from what you actually did\n• Presentation slides from your real work\n\nI will not invent a SIWES experience or write a fake report. Send your real activities/draft and we polish it together.\n📲 WhatsApp: ${wa()}`;
}
export function cvOutlineText() {
  return `📄 *CV Outline*\n1. Name + phone + email + location\n2. Career objective (2–3 lines, honest)\n3. Education (school, qualification, year)\n4. Skills (only skills you truly have)\n5. Experience/projects (what you did + result)\n6. Certifications\n7. Referees available on request\n\nKeep it to 1–2 pages. Never invent qualifications or experience.`;
}
export function letterText(type = '') {
  const key = clean(type, 30).toLowerCase();
  const types = {
    permission: 'Subject: Request for Permission\n\nDear Sir/Ma,\nI humbly request permission to be absent on [date] because [honest reason]. I will catch up on all missed work.\nThank you for your understanding.\n\nYours faithfully,\n[Your name, class/department]',
    application: 'Subject: Application for [Position/Admission]\n\nDear Sir/Ma,\nI wish to apply for [position] at [organisation]. I have [real qualification/experience] and I am ready to learn and work diligently.\nI would be grateful for an opportunity for an interview.\n\nYours faithfully,\n[Your name, phone]',
    apology: 'Subject: Letter of Apology\n\nDear Sir/Ma,\nI sincerely apologise for [what happened]. It was my responsibility and I have learned from it. I promise to do better.\nThank you for your understanding.\n\nYours faithfully,\n[Your name]',
    enquiry: 'Subject: Enquiry about [Topic]\n\nDear Sir/Ma,\nI am writing to enquire about [topic]. Please kindly provide information on [specific questions].\nThank you for your time.\n\nYours faithfully,\n[Your name, phone]',
  };
  if (!types[key]) return `✉️ Usage: .letter permission\nTypes: ${Object.keys(types).join(' · ')}`;
  return `✉️ *Formal Letter — ${key}*\n[Your address]\n[Date]\n[Recipient address]\n\n${types[key]}\n\nReplace every [bracket] with your real details before sending.`;
}

// .mailschool — draft/confirmation only. No mail transport, no credentials,
// nothing is sent by the bot. User reviews and sends from their own email.
export const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
export function mailSchoolDraftText({ from, to, subject, message }) {
  return `✉️ *School Email Draft — NOT SENT*\nFrom (your email): ${from}\nTo (school email): ${to}\nSubject: ${subject}\n\nDear Sir/Ma,\n\n${message}\n\nThank you for your time. I look forward to your reply.\n\nYours faithfully,\n[Your full name]\n[Phone number]\n\n⚠️ Check every detail. The bot does not send email and will never ask for your email password.\nReply *.mailschool confirm* to confirm this draft is correct, or *.mailschool cancel* to discard it.`;
}
export const mailSchoolUsage = () =>
  '✉️ *Mail School — Draft Helper*\nUsage:\n.mailschool your@email.com | school@email.com | Subject | Your message\n\nExample:\n.mailschool student@gmail.com | info@school.edu.ng | Admission Enquiry | Please, when does screening start?\n\nYou provide both addresses and the message. I only prepare a draft for your review — I do not send email and I will never ask for your password.';

// ---------- Money / life ----------
export function profitCalcText(args = []) {
  const cost = parseAmount(args[0]);
  const selling = parseAmount(args[1]);
  const qty = Math.max(1, Math.floor(Number(args[2])) || 1);
  if (!cost || !selling) return '🧮 Usage: .profitcalc 700 1000\n(cost price, selling price, optional quantity)';
  const profit = (selling - cost) * qty;
  const margin = selling ? ((selling - cost) / selling) * 100 : 0;
  return `🧮 *Profit Calculator*\nCost: *${naira(cost)}* · Selling: *${naira(selling)}*${qty > 1 ? ` · Qty: *${qty}*` : ''}\n${profit >= 0 ? '✅ Profit' : '⚠️ Loss'}: *${naira(Math.abs(profit))}*\nMargin: *${margin.toFixed(1)}%*`;
}
export function discountCalcText(args = []) {
  const price = parseAmount(args[0]);
  const pct = Number(args[1]);
  if (!price || !Number.isFinite(pct) || pct < 0 || pct > 100) return '🧮 Usage: .discountcalc 10000 20';
  const off = (price * pct) / 100;
  return `🧮 *Discount Calculator*\nOriginal: *${naira(price)}*\nDiscount: *${pct}%* (${naira(Math.round(off))} off)\nYou pay: *${naira(Math.round(price - off))}*`;
}
export function budgetText(args = []) {
  const amount = parseAmount(args[0]);
  if (!amount) return '💰 Usage: .budget 50000';
  const part = (p) => naira(Math.round((amount * p) / 100));
  return `💰 *Budget Helper — ${naira(amount)}*\n🏠 Needs (50%): *${part(50)}*\n🎮 Wants (30%): *${part(30)}*\n🏦 Savings (20%): *${part(20)}*\n\nAdjust to your reality — save something first, even if small. Track spending: .expense`;
}
const RECIPES = {
  jollof: 'Jollof Rice: blend tomatoes/peppers/onion, fry in oil with seasoning and thyme, add washed rice + stock, steam on low heat until done. Serve with chicken/egg and plantain.',
  egusi: 'Egusi Soup: mix ground egusi with a little water, cook in palm-oil pepper base with meat/fish stock, add ugu leaves last. Serve with swallow.',
  beans: 'Beans Porridge: boil beans until soft, add palm oil, pepper, onion, crayfish and seasoning; simmer until thick. Serve with plantain or bread.',
  indomie: 'Indomie Special: boil noodles 2 minutes, stir-fry with egg, pepper, onion and vegetables, add seasoning last.',
  yam: 'Yam Porridge: boil yam cubes in water with palm oil, pepper, onion and crayfish until soft and thick. Add ugu if you like.',
  spaghetti: 'Spaghetti: boil pasta, make tomato-pepper sauce with onion and seasoning, mix and steam 3 minutes. Add egg, sardine or chicken.',
};
export function recipeText(food = '') {
  const key = clean(food, 30).toLowerCase();
  if (!RECIPES[key]) return `🍲 Usage: .recipe jollof\nRecipes: ${Object.keys(RECIPES).join(' · ')}`;
  return `🍲 *${key[0].toUpperCase()}${key.slice(1)}*\n${RECIPES[key]}\n\nWash hands and ingredients; cook food thoroughly.`;
}
export function workoutText(args = []) {
  const mins = Math.floor(Number(args[0]));
  if (!Number.isInteger(mins) || mins < 5 || mins > 120) return '🏃 Usage: .workout 15  (minutes, 5–120)';
  const rounds = Math.max(1, Math.round(mins / 5));
  return `🏃 *No-Equipment Workout — ${mins} minutes*\nWarm up 2 minutes (march in place, arm circles).\nRepeat ${rounds} round(s):\n• 10 squats\n• 8 push-ups (knees down if needed)\n• 20 jumping jacks\n• 30-second plank\nRest 1 minute between rounds. Cool down and stretch.\n\n⚠️ Stop if you feel pain or dizziness. This is general fitness guidance, not medical advice.`;
}
export function passwordGenText(lengthRaw) {
  const len = Math.min(32, Math.max(12, Math.floor(Number(lengthRaw)) || 16));
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%*';
  const bytes = randomBytes(len);
  const pwd = [...bytes].map((b) => chars[b % chars.length]).join('');
  return `🔐 *Strong Password Suggestion (${len} characters)*\n${pwd}\n\nSave it in a safe place now — the bot does not store it. Do not share passwords with anybody, including anybody claiming to be support.`;
}

// ---------- Fun / names ----------
const PROVERBS = [
  ['A patient dog eats the fattest bone.', 'Patience brings reward.'],
  ['Little drops of water make a mighty ocean.', 'Small consistent effort grows big.'],
  ['When the root is deep, there is no reason to fear the wind.', 'Strong foundations survive hard times.'],
  ['A child who washes his hands clean eats with elders.', 'Good conduct opens doors.'],
  ['No matter how long the night, the day will break.', 'Hard times do not last forever.'],
  ['The lizard that jumped from the high iroko tree said he would praise himself if no one else did.', 'Celebrate your own progress.'],
];
export function proverbText() {
  const [p, meaning] = pick(PROVERBS);
  return `🌍 *Proverb*\n“${p}”\nMeaning: ${meaning}`;
}
const AFFIRMATIONS = [
  'I am building my future one honest step at a time.',
  'My small daily effort is becoming big results.',
  'I can learn, adjust and win.',
  'Today, I choose focus over fear.',
  'My work has value and my time matters.',
  'I am patient with my growth and proud of my progress.',
];
export const affirmationText = () => `✨ *Daily Affirmation*\n${pick(AFFIRMATIONS)}`;
const DEBATES = [
  'Social media does more good than harm for Nigerian youths.',
  'Online learning is better than classroom learning.',
  'Money is more important than free time.',
  'Gaming can be a real career in Nigeria.',
  'Homework should be abolished in secondary schools.',
];
export function debateText() {
  return `🗣️ *Debate Topic*\n${pick(DEBATES)}\n\nFor: give 3 strong points with examples.\nAgainst: answer each point with evidence.\nKeep it respectful — attack ideas, not people.`;
}
const THIS_OR_THAT = [
  'Free Fire or COD Mobile?', 'Jollof or Fried Rice?', 'Morning training or night training?',
  'Data or airtime?', 'Solo rank or squad rank?', 'Android or iPhone?',
  'Save money or invest in business?', 'Lagos or Abuja?',
];
export const thisOrThatText = () => `🤔 *This or That?*\n${pick(THIS_OR_THAT)}\nReply with your choice and why!`;
const MOST_LIKELY = [
  'Who is most likely to get Booyah first today?',
  'Who is most likely to reply to messages at 2am?',
  'Who is most likely to become a millionaire first?',
  'Who is most likely to forget their charger at home?',
  'Who is most likely to win a 1v1 against everyone here?',
];
export const mostLikelyText = () => `👥 *Most Likely*\n${pick(MOST_LIKELY)}\nTag the person — keep it clean and friendly!`;
export function nicknameText(name = '') {
  const base = clean(name, 24).replace(/[^a-z0-9 ]/gi, '').trim();
  if (!base) return '🏷️ Usage: .nickname Mubarak';
  const one = base.replace(/\s+/g, '');
  return `🏷️ *Nickname Ideas for ${base}*\n• ${one}Star\n• Mr${one}\n• ${one}Boss\n• Young${one}\n• ${one}Plug\n• King${one}\n• ${one}Official`;
}
export function teamNameText(style = '') {
  const key = clean(style, 20).toLowerCase();
  const lists = {
    football: ['Naija Strikers', 'Lagos Lions', 'Golden Eagles FC', 'Street Kings'],
    gaming: ['Booyah Squad', 'Headshot Union', 'Zone Kings', 'Silent Clutch'],
    class: ['Brain Box', 'Future Leaders', 'Team Excellence', 'Bright Minds'],
  };
  const list = lists[key] || [...lists.football, ...lists.gaming];
  return `👥 *Team Name Ideas${lists[key] ? ` — ${key}` : ''}*\n${list.map((v) => `• ${v}`).join('\n')}\nStyles: .teamname football · gaming · class`;
}
