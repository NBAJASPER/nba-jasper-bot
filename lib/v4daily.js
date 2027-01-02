// NBA JASPER BOT V4 daily-work helpers (batch 1).
// Pure text/calculation logic only: no socket, session, or handler access,
// so these helpers can be unit-tested without touching Baileys state.
import { config } from '../config.js';
import { loadSettings } from './settings.js';

export const naira = (n) => `₦${Number(n).toLocaleString('en-NG')}`;
export const clean = (s, max = 120) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
export const parseAmount = (s) => {
  const n = Number(String(s || '').replace(/[₦,]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const pickSeeded = (arr, seedText) => {
  let h = 0;
  for (const ch of String(seedText || Date.now())) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return arr[h % arr.length];
};
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// One source for the prices quoted by V4 commands. Confirm on WhatsApp
// before paying: prices can change and no price here is invented.
export const DATA_PRICES = {
  mtn: { label: 'MTN', plans: { '1gb': 500, '2gb': 900, '5gb': 1850 } },
  airtel: { label: 'Airtel', plans: { '2gb': 900, '5gb': 2150 } },
  glo: { label: 'Glo', plans: { '1gb': 300, '2.5gb': 480 } },
  '9mobile': { label: '9mobile', plans: { '1gb': 550 } },
};
export const DIAMOND_PRICES = [
  [110, 1471], [231, 2942], [583, 7355], [1188, 14710], [2420, 29420],
];

export function dataPricesText(network = '') {
  const key = clean(network, 20).toLowerCase();
  const rows = Object.entries(DATA_PRICES)
    .filter(([k]) => !key || k === key)
    .map(([k, v]) => `*${v.label}:* ${Object.entries(v.plans).map(([p, price]) => `${p.toUpperCase()} ${naira(loadSettings().v4Owner?.dataPrices?.[`${k}:${p}`] || price)}`).join(' · ')}`);
  if (!rows.length) return '📶 Networks: MTN · Airtel · Glo · 9mobile\nUsage: .dataprices or .dataprices mtn';
  return `📶 *Cheap Data Prices*\n${rows.join('\n')}\n\nOrder: .buydata <network> <plan> <number>\nExample: .buydata mtn 1gb 09012345678\nPrices can change — confirm before you pay.`;
}

export function payDetailsText(service = '') {
  const s = clean(service, 30).toLowerCase();
  const override = loadSettings().v4Owner?.paydetails?.[s || 'general'];
  if (override) return `💳 *Payment — ${config.store.name}*\n${override}\n\nAfter payment, send your payment screenshot on WhatsApp ${config.store.whatsapp} ✅`;
  const general = config.payments.general
    .map((p) => `🏦 ${p.bank}: *${p.number}*\n     Name: ${p.name}`).join('\n');
  const data = `🏦 ${config.payments.data.bank}: *${config.payments.data.number}*\n     Name: ${config.payments.data.name}`;
  if (s === 'data' || s === 'airtime') {
    return `💳 *Data Payment — ${config.store.name}*\n${data}\n\nAfter payment, send proof + number + network + plan on WhatsApp ${config.store.whatsapp} ✅`;
  }
  if (s && !['general', 'store', 'sensitivity', 'rank', 'diamonds', 'website', 'premium'].includes(s)) {
    return '💳 Usage: .paydetails · .paydetails data\nUse .paydetails data for data payment; other services use the general accounts.';
  }
  return `💳 *Payment Accounts — ${config.store.name}*\n${general}\n\n📶 *Data payment only:*\n${data}\n\nAfter payment, send your payment screenshot on WhatsApp ${config.store.whatsapp} ✅`;
}

export function buyDataText(args = []) {
  const [networkRaw, planRaw, numberRaw] = args;
  const network = clean(networkRaw, 20).toLowerCase();
  const plan = clean(planRaw, 20).toLowerCase().replace(/\s/g, '');
  const number = String(numberRaw || '').replace(/\D/g, '');
  if (loadSettings().v4Owner?.dataOn === false) return '⏸️ Data/airtime sales are paused right now. Please try again later or message us on WhatsApp ' + config.store.whatsapp;
  const entry = DATA_PRICES[network];
  const price = loadSettings().v4Owner?.dataPrices?.[`${network}:${plan}`] || entry?.plans[plan];
  if (!entry || !price || !/^(234\d{10}|0\d{10})$/.test(number)) {
    return `📶 *Buy Cheap Data*\nUsage: .buydata <network> <plan> <number>\nExample: .buydata mtn 1gb 09012345678\n\n${dataPricesText()}`;
  }
  return `🧾 *Data Order Summary*\n📶 Network: *${entry.label}*\n📦 Plan: *${plan.toUpperCase()}*\n📱 Number to credit: *${number}*\n💰 Price: *${naira(price)}*\n\n${payDetailsText('data')}\n\n📸 Send proof in this exact format:\nProof + ${number} + ${entry.label} + ${plan.toUpperCase()}\nDelivery starts after payment is confirmed.`;
}

export function airtimeText() {
  return `📲 *Airtime — All Networks*\nDiscounted airtime is available for MTN, Airtel, Glo and 9mobile.\n\nSend the network, amount and number to credit on WhatsApp ${config.store.whatsapp} and confirm the exact amount to pay before you transfer.\n📶 Data prices: .dataprices`;
}

export function tweakText(phone = '') {
  const p = clean(phone, 60);
  if (!p) {
    return '🎯 *Premium Tweak*\nTell me your exact phone model so I can give your starting setup.\nUsage: .tweak Tecno Spark 20\nUsage: .tweak iPhone 11';
  }
  const low = /spark|pop|itel|infinix hot|tecno camon 1[0-7]\b|redmi [0-9]\b|galaxy a0/i.test(p);
  const iphone = /iphone/i.test(p);
  const tier = iphone ? 'iPhone' : low ? 'budget Android' : 'mid/high Android';
  const general = iphone ? '95–100' : low ? '90–96' : '94–100';
  const button = iphone ? '48–54%' : low ? '52–58%' : '50–56%';
  return `🎯 *Premium Tweak — ${p}*\n📱 Phone tier: *${tier}*\n\n*Sensitivity starting point*\n• General: ${general}\n• Red Dot: 90–96\n• 2x Scope: 85–92\n• 4x Scope: 80–88\n• Sniper Scope: 55–65\n• Free Look: 70–80\n🔘 Shooting button size: *${button}*\n\n*Inner phone settings*\n• Graphics: Smooth, highest frame rate your phone stays stable on\n• Close background apps before ranked\n• Turn off battery saver while playing\n• Use a stable network and charge above 30% for ranked\n\n⚠️ This setup is tuned to improve headshots; no headshot rate is guaranteed. Test in training, then adjust by 2–3 points only.`;
}

const FF_PREFIX = ['Shadow', 'Neon', 'Ghost', 'Viper', 'Storm', 'Blaze', 'Echo', 'Rogue', 'Titan', 'Nova'];
const FF_SUFFIX = ['Sniper', 'Legend', 'King', 'Wolf', 'Hunter', 'Prince', 'Ace', 'Boss', 'Star', 'Fox'];
export function ffNameText(name = '') {
  const base = clean(name, 24).replace(/[^a-z0-9 ]/gi, '') || 'Jasper';
  const one = base.replace(/\s+/g, '');
  const variants = [
    `${pickSeeded(FF_PREFIX, base)}${one}`,
    `${one}${pickSeeded(FF_SUFFIX, `${base}2`)}`,
    `乂${one}乂`, `${one}OP`, `Mr${one}`, `${one}FF`,
    `${pickSeeded(FF_PREFIX, `${base}3`)}乂${one}`,
    `${one}乂${pickSeeded(FF_SUFFIX, `${base}4`)}`,
  ];
  return `🎮 *Free Fire Name Ideas for ${base}*\n${[...new Set(variants)].map((v) => `• ${v}`).join('\n')}\n\nCheck availability in-game before you use a name card.`;
}

export function squadNameText(style = '') {
  const styles = {
    pro: ['Silent Booyah', 'Headshot Union', 'Zone Kings', 'Clutch Department', 'No Mercy Squad'],
    funny: ['WiFi Warriors', 'Last Zone Landlords', 'Chicken Missing', 'Ping Revealed', 'Gloo Wall Mechanics'],
    dark: ['Shadow Covenant', 'Night Hunters', 'Black Zone', 'Silent Reapers', 'Crimson Wolves'],
    nigerian: ['Naija Booyah', 'Lagos Legends', 'Osogbo Snipers', 'Area Boys FF', 'Naija Clutch'],
  };
  const key = clean(style, 20).toLowerCase();
  const list = styles[key] || [...styles.pro, ...styles.nigerian];
  return `👥 *Squad Name Ideas${key && styles[key] ? ` — ${key}` : ''}*\n${list.map((v) => `• ${v}`).join('\n')}\n\nStyles: .squadname pro · funny · dark · nigerian`;
}

export function ffChallengeText(date = new Date()) {
  const modes = ['Clash Squad', 'Lone Wolf 1v1', 'Battle Royale ranked', 'Lone Wolf 2v2'];
  const weapons = ['MP40', 'M1887', 'UMP', 'Desert Eagle', 'M1014', 'Woodpecker'];
  const targets = ['win 3 rounds in a row', 'get 5 headshot kills', 'finish top 3 twice', 'win without buying a helmet', 'get 8 kills in one match'];
  const seed = date.toISOString().slice(0, 10);
  return `🏆 *Daily Free Fire Challenge*\n🎮 Mode: *${pickSeeded(modes, seed)}*\n🔫 Main weapon: *${pickSeeded(weapons, `${seed}w`)}*\n🎯 Target: *${pickSeeded(targets, `${seed}t`)}*\n\nScreenshot your result and share it with your squad. No hacks, no config — skill only.`;
}

export function businessQuoteText(service = '') {
  const s = clean(service, 80).toLowerCase();
  const table = {
    'website landing': ['Landing page website', 10000],
    'website business': ['Business website (3–5 pages)', 30000],
    'website store': ['Online store website', 60000],
    'sensitivity medium': ['Medium Sensitivity + Tweak', 2000],
    'sensitivity high': ['High Sensitivity (given personally by NBA)', 7000],
    premium: ['NBA JASPER BOT Premium — 30 days', 1000],
  };
  const hit = table[s] || (s === 'website' ? table['website business'] : null);
  if (!hit) {
    return '🧾 Usage: .quote website landing\nOptions: website landing · website business · website store · sensitivity medium · sensitivity high · premium';
  }
  return `🧾 *Quotation — ${config.store.name}*\nService: *${hit[0]}*\nPrice: *${naira(hit[1])}*\n\nFinal scope is confirmed before payment. Website promo prices run until 1 February 2027.\n📲 WhatsApp: ${config.store.whatsapp}\n🌐 ${config.store.website}`;
}

export function invoiceText(args = [], receipt = false) {
  // .invoice <amount> <item...> | <customer>  (pipe form is clearest)
  const raw = args.join(' ');
  const [left, customerRaw] = raw.split('|').map((x) => clean(x, 100));
  const parts = (left || '').split(/\s+/).filter(Boolean);
  const amount = parseAmount(parts[0]);
  const item = clean(parts.slice(1).join(' '), 80);
  const customer = clean(customerRaw, 60);
  if (!amount || !item || !customer) {
    const name = receipt ? 'receipttext' : 'invoice';
    return `🧾 Usage: .${name} 2000 Medium Sensitivity | Ahmad`;
  }
  const title = receipt ? 'Payment Receipt' : 'Invoice';
  const status = receipt ? '✅ Payment received. Thank you for your patronage.' : 'Please confirm this invoice before making payment.';
  return `🧾 *${title} — ${config.store.name}*\nCustomer: *${customer}*\nItem: *${item}*\nAmount: *${naira(amount)}*\nDate: ${new Date().toDateString()}\n\n${status}\n📲 WhatsApp: ${config.store.whatsapp}`;
}

export function productDescText(product = '') {
  const p = clean(product, 80);
  if (!p) return '🛍️ Usage: .productdesc finger sleeves';
  return `🛍️ *${p}*\nBuilt for daily use and made to solve a real problem, not just to look fine online.\n\n✅ Practical and easy to use\n✅ Good value for your money\n✅ Order support on WhatsApp before and after payment\n\n📲 Order now: WhatsApp ${config.store.whatsapp}\n🌐 ${config.store.website}\n\nConfirm current price and availability before you pay.`;
}

export function captionText(topic = '') {
  const t = clean(topic, 80);
  if (!t) return null; // caller falls back to the existing random caption
  const tag = t.replace(/[^a-z0-9 ]/gi, '').trim().split(/\s+/).map((w) => `#${w}`).join(' ');
  return `📸 *${t}*\nNo long talk — quality you can trust, service that will not stress you. 🔥\n\nSend a message now to order or ask questions.\n📲 WhatsApp: ${config.store.whatsapp}\n🌐 ${config.store.website}\n\n${tag} #NBAJasperTech #Nigeria #FYP`;
}

export function studyPlanText(args = []) {
  const days = Math.floor(Number(args[args.length - 1]));
  const subject = clean(args.slice(0, -1).join(' '), 60);
  if (!subject || !Number.isInteger(days) || days < 1 || days > 90) {
    return '📚 Usage: .studyplan maths 14\nSubject first, then number of days (1–90).';
  }
  const phase = Math.max(1, Math.round(days / 3));
  return `📚 *Study Plan — ${subject} (${days} days)*\n\n*Days 1–${phase}: Learn*\n• 2 focused sessions daily (45 minutes each)\n• Write short notes in your own words after each topic\n\n*Days ${phase + 1}–${Math.max(phase + 1, days - phase)}: Practice*\n• Past-question style practice every day\n• Mark mistakes and redo only the weak topics\n\n*Final ${phase} day(s): Revise*\n• Formula/key-point revision\n• One timed practice, then rest well before the exam\n\nSmall daily work beats last-minute panic. Start today.`;
}

// Original practice questions only — no leaked exam material.
export const QUIZZES = {
  jamb: [
    ['English', 'Choose the word closest in meaning to “rapid”.', ['Slow', 'Fast', 'Weak', 'Late'], 'b'],
    ['Mathematics', 'If x + 7 = 15, what is x?', ['6', '7', '8', '9'], 'c'],
    ['Mathematics', 'What is 15% of 200?', ['20', '25', '30', '35'], 'c'],
    ['English', 'Choose the correct sentence.', ['She go to school daily.', 'She goes to school daily.', 'She going school daily.', 'She gone to school daily.'], 'b'],
    ['Biology', 'Which organ pumps blood round the body?', ['Liver', 'Lung', 'Heart', 'Kidney'], 'c'],
    ['Chemistry', 'What is the chemical symbol for water?', ['CO2', 'H2O', 'O2', 'NaCl'], 'b'],
    ['Physics', 'Speed is calculated as:', ['Distance × time', 'Distance ÷ time', 'Time ÷ distance', 'Mass × distance'], 'b'],
    ['Government', 'Nigeria operates which system of government?', ['Unitary', 'Confederal', 'Federal', 'Monarchy'], 'c'],
    ['Mathematics', 'Simplify: 3² + 4²', ['14', '25', '49', '7'], 'b'],
    ['English', 'The plural of “child” is:', ['Childs', 'Children', 'Childes', 'Childrens'], 'b'],
    ['Biology', 'Plants make food mainly by:', ['Respiration', 'Photosynthesis', 'Digestion', 'Fermentation'], 'b'],
    ['Chemistry', 'Which gas do humans need for respiration?', ['Carbon dioxide', 'Nitrogen', 'Oxygen', 'Hydrogen'], 'c'],
  ],
  waec: [
    ['English', 'Choose the antonym of “ancient”.', ['Old', 'Modern', 'Weak', 'Rare'], 'b'],
    ['Mathematics', 'Solve: 2x = 18', ['7', '8', '9', '10'], 'c'],
    ['Mathematics', 'The next number in 2, 5, 8, 11 is:', ['12', '13', '14', '15'], 'c'],
    ['Biology', 'The powerhouse of the cell is the:', ['Nucleus', 'Ribosome', 'Mitochondrion', 'Vacuole'], 'c'],
    ['Chemistry', 'An acid turns blue litmus paper:', ['Blue', 'Red', 'Green', 'Yellow'], 'b'],
    ['Physics', 'The SI unit of force is:', ['Joule', 'Watt', 'Newton', 'Pascal'], 'c'],
    ['Geography', 'Which is the longest river in Africa?', ['Niger', 'Congo', 'Nile', 'Zambezi'], 'c'],
    ['English', '“He has ___ his homework.”', ['do', 'did', 'done', 'does'], 'c'],
    ['Mathematics', 'Area of a rectangle 8 cm by 5 cm is:', ['13 cm²', '26 cm²', '40 cm²', '80 cm²'], 'c'],
    ['Biology', 'Which blood cells carry oxygen?', ['White cells', 'Red cells', 'Platelets', 'Plasma cells'], 'b'],
    ['Chemistry', 'The symbol for sodium is:', ['S', 'So', 'Na', 'Sd'], 'c'],
    ['Literature', 'A comparison using “like” or “as” is a:', ['Metaphor', 'Simile', 'Irony', 'Hyperbole'], 'b'],
  ],
};
const quizState = new Map(); // sender -> { kind, answer, subject }
export function quizText(kind, sender, answerRaw = '') {
  const label = kind === 'jamb' ? 'JAMB' : 'WAEC';
  const answer = clean(answerRaw, 5).toLowerCase();
  if (/^[a-d]$/.test(answer)) {
    const pending = quizState.get(sender);
    if (!pending || pending.kind !== kind) return `📝 No ${label} question waiting. Start one: .${kind}quiz`;
    quizState.delete(sender);
    return answer === pending.answer
      ? `✅ Correct! Well done.\nNext question: .${kind}quiz`
      : `❌ Not quite. The correct answer was *${pending.answer.toUpperCase()}*.\nTry another: .${kind}quiz`;
  }
  const [subject, q, options, correct] = pick(QUIZZES[kind]);
  if (quizState.size > 5000) quizState.clear();
  quizState.set(sender, { kind, answer: correct, subject });
  return `📝 *${label} Practice — ${subject}*\n${q}\n\n${options.map((o, i) => `${'ABCD'[i]}) ${o}`).join('\n')}\n\nReply with: .${kind}quiz a/b/c/d`;
}

export function splitBillText(args = []) {
  const amount = parseAmount(args[0]);
  const people = Math.floor(Number(args[1]));
  if (!amount || !Number.isInteger(people) || people < 1 || people > 1000) {
    return '🧮 Usage: .splitbill 18000 4';
  }
  const each = amount / people;
  return `🧮 *Split Bill*\nTotal: *${naira(amount)}*\nPeople: *${people}*\nEach person pays: *${naira(Math.round(each * 100) / 100)}*`;
}

export function saveCalcText(args = []) {
  const goal = parseAmount(args[0]);
  const amount = parseAmount(args[1]);
  const period = clean(args[2], 20).toLowerCase();
  if (!goal || !amount || !['daily', 'weekly', 'monthly'].includes(period)) {
    return '💰 Usage: .savecalc 50000 1000 daily\nPeriod: daily · weekly · monthly';
  }
  const periods = Math.ceil(goal / amount);
  const days = period === 'daily' ? periods : period === 'weekly' ? periods * 7 : periods * 30;
  return `💰 *Savings Calculator*\nGoal: *${naira(goal)}*\nSaving: *${naira(amount)} ${period}*\nYou reach your goal in about *${periods} ${period === 'daily' ? 'day(s)' : period === 'weekly' ? 'week(s)' : 'month(s)'}* (≈${days} days).\n\nStay consistent — small money saved daily becomes big money.`;
}
