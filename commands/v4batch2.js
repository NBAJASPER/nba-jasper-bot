// NBA JASPER BOT V4 batch 2 — daily usefulness (text/static) + school help.
// No live-session access. .mailschool is draft/confirmation only: the bot
// has no mail transport and never asks for or stores email credentials.
import { config } from '../config.js';
import { loadSettings } from '../lib/settings.js';
import { clean, naira } from '../lib/v4daily.js';
import * as b2 from '../lib/v4batch2.js';

const cmd = (name, aliases, category, desc, run, opts = {}) => ({ name, aliases, category, desc, run, ...opts });
const premiumOnly = { premium: true };
const simple = (name, category, desc, fn, opts) =>
  cmd(name, [], category, desc, async (ctx) => ctx.reply(fn(ctx)), opts);

// sender -> { from, to, subject, message, at } draft awaiting confirmation.
const mailDrafts = new Map();
const MAIL_DRAFT_TTL_MS = 10 * 60 * 1000;

const NEW_COMMANDS = [
  'product', 'services', 'paid', 'storelink', 'faqstore', 'buyairtime',
  'network', 'databalance', 'airtimebalance', 'datacode', 'proof', 'datafaq',
  'buydiamonds', 'clanname', 'ffcombo', 'ffweapon', 'ffmap', 'ffquiz',
  'ffsettings', 'hud', 'customroom', 'tournament', 'botservice',
  'businessname', 'slogan', 'thankcustomer', 'bio', 'schoolhelp',
  'admission', 'mailschool', 'necoquiz', 'englishquiz', 'essayoutline',
  'explain', 'formula', 'examcountdown', 'siweshelp', 'cvoutline', 'letter',
  'profitcalc', 'discountcalc', 'expenses', 'budget', 'recipe', 'workout',
  'daysuntil', 'passwordgen', 'proverb', 'affirmation', 'debate',
  'thisorthat', 'mostlikely', 'nickname', 'teamname', 'menustore', 'menuff',
  'menubusiness', 'menustudy', 'menupremium', 'new', 'checkpremium',
  'products', 'rankcalc', 'pricelist', 'hashtags',
];

export default [
  // Store / data
  simple('products', 'STORE', 'Gaming gear catalog', () => b2.productsText()),
  simple('product', 'STORE', 'One product detail: .product powerbank', (ctx) => b2.productText(ctx.text)),
  simple('services', 'STORE', 'All store services and prices', () => b2.servicesText()),
  simple('paid', 'STORE', 'I have paid — proof format: .paid data', (ctx) => b2.paidText(ctx.args)),
  simple('storelink', 'STORE', 'Official store link', () => b2.storeLinkText()),
  simple('faqstore', 'STORE', 'Store FAQs', () => b2.faqStoreText()),
  simple('buyairtime', 'STORE', 'Buy airtime: .buyairtime mtn 500 09012345678', (ctx) => b2.buyAirtimeText(ctx.args)),
  simple('network', 'STORE', 'Likely network from number: .network 09012345678', (ctx) => b2.networkText(ctx.args[0])),
  simple('databalance', 'STORE', 'Data balance USSD code', () => b2.dataBalanceText()),
  simple('airtimebalance', 'STORE', 'Airtime balance USSD code', () => b2.airtimeBalanceText()),
  simple('datacode', 'STORE', 'Useful USSD codes: .datacode mtn', (ctx) => b2.dataCodeText(ctx.args[0])),
  simple('proof', 'STORE', 'Payment proof format', () => b2.proofText()),
  simple('datafaq', 'STORE', 'Data buying FAQs', () => b2.dataFaqText()),
  simple('buydiamonds', 'STORE', 'Buy diamonds: .buydiamonds 110 <uid>', (ctx) => b2.buyDiamondsText(ctx.args)),
  simple('rankcalc', 'STORE', 'Rank price calculator: .rankcalc 30 40', (ctx) => b2.rankCalcText(ctx.args)),
  cmd('pricelist', [], 'PREMIUM', 'Format a seller price list (premium)', async (ctx) =>
    ctx.reply(b2.priceListText(ctx.text)), premiumOnly),
  simple('hashtags', 'FUN', 'Hashtags for a post: .hashtags free fire nigeria', (ctx) => b2.hashtagsText(ctx.text)),

  // Free Fire
  simple('clanname', 'STORE', 'Clan name + tag ideas: .clanname pro', (ctx) => b2.clanNameText(ctx.args[0])),
  simple('ffcombo', 'STORE', 'FF combo ideas: .ffcombo rusher', (ctx) => b2.ffComboText(ctx.args[0])),
  simple('ffweapon', 'STORE', 'Weapon guide: .ffweapon mp40', (ctx) => b2.ffWeaponText(ctx.text)),
  simple('ffmap', 'STORE', 'Map tips: .ffmap bermuda', (ctx) => b2.ffMapText(ctx.args[0])),
  simple('ffquiz', 'FUN', 'Free Fire quiz: .ffquiz then .ffquiz a', (ctx) => b2.ffQuizText(ctx.sender, ctx.args[0])),
  simple('ffsettings', 'STORE', 'Legit FF settings checklist', () => b2.ffSettingsText()),
  simple('hud', 'STORE', 'HUD layout tips: .hud rusher', (ctx) => b2.hudText(ctx.args[0])),
  simple('customroom', 'GROUP', 'Custom room rules: .customroom 1v1', (ctx) => b2.customRoomText(ctx.text)),
  simple('tournament', 'GROUP', 'Tournament bracket: .tournament 8', (ctx) => b2.tournamentText(ctx.args)),

  // Business
  simple('botservice', 'STORE', 'WhatsApp/Telegram/Discord bot service', () => b2.botServiceText()),
  simple('businessname', 'TOOLS', 'Business name ideas: .businessname tech', (ctx) => b2.businessNameText(ctx.text)),
  simple('slogan', 'TOOLS', 'Slogan ideas: .slogan NBA JASPER TECH', (ctx) => b2.sloganText(ctx.text)),
  simple('thankcustomer', 'TOOLS', 'Thank-you message for customers', () => b2.thankCustomerText()),
  simple('bio', 'FUN', 'Bio ideas: .bio gaming', (ctx) => b2.bioText(ctx.args[0])),

  // School
  simple('schoolhelp', 'TOOLS', 'All school help commands', () => b2.schoolHelpText()),
  simple('admission', 'TOOLS', 'Admission guidance steps', () => b2.admissionText()),
  cmd('mailschool', ['schoolmail'], 'TOOLS', 'Draft a school email (draft only, you send it)', async (ctx) => {
    const sub = clean(ctx.args[0], 20).toLowerCase();
    if (sub === 'confirm' || sub === 'cancel') {
      const draft = mailDrafts.get(ctx.sender);
      mailDrafts.delete(ctx.sender);
      if (!draft || Date.now() - draft.at > MAIL_DRAFT_TTL_MS) {
        return ctx.reply('✉️ No school email draft waiting (drafts expire after 10 minutes).\n' + b2.mailSchoolUsage());
      }
      if (sub === 'cancel') return ctx.reply('🗑️ School email draft discarded. Nothing was sent.');
      // Explicit confirmation received — but there is deliberately no mail
      // transport/credential in the bot, so sending stays with the user.
      return ctx.reply(
        `✅ Draft confirmed — ready for you to send from your own email (${draft.from}) to ${draft.to}.\n\n`
        + `Subject: ${draft.subject}\n\nDear Sir/Ma,\n\n${draft.message}\n\nThank you for your time. I look forward to your reply.\n\nYours faithfully,\n[Your full name]\n[Phone number]\n\n`
        + 'Copy this into your email app and send it yourself. The bot does not send email and never asks for your password.',
      );
    }
    const parts = String(ctx.text || '').split('|').map((x) => x.trim());
    const [from, to, subject, ...rest] = parts;
    const message = clean(rest.join('|'), 1000);
    if (parts.length < 4 || !b2.validEmail(from) || !b2.validEmail(to) || !clean(subject, 120) || !message) {
      return ctx.reply(b2.mailSchoolUsage());
    }
    if (mailDrafts.size > 1000) mailDrafts.clear();
    const draft = { from, to, subject: clean(subject, 120), message, at: Date.now() };
    mailDrafts.set(ctx.sender, draft);
    return ctx.reply(b2.mailSchoolDraftText(draft));
  }),
  simple('necoquiz', 'TOOLS', 'Original NECO-style practice question', (ctx) => b2.schoolQuizText('neco', ctx.sender, ctx.args[0])),
  simple('englishquiz', 'TOOLS', 'English grammar/vocabulary quiz', (ctx) => b2.schoolQuizText('english', ctx.sender, ctx.args[0])),
  simple('essayoutline', 'TOOLS', 'Essay outline guide: .essayoutline discipline', (ctx) => b2.essayOutlineText(ctx.text)),
  simple('explain', 'TOOLS', 'Explain a school topic: .explain photosynthesis', (ctx) => b2.explainText(ctx.text)),
  simple('formula', 'TOOLS', 'Common formulas: .formula speed', (ctx) => b2.formulaText(ctx.text)),
  simple('examcountdown', 'TOOLS', 'Exam countdown: .examcountdown JAMB 2027-04-01', (ctx) => b2.examCountdownText(ctx.args)),
  simple('siweshelp', 'TOOLS', 'Legitimate SIWES report support', () => b2.siwesHelpText()),
  simple('cvoutline', 'TOOLS', 'CV outline and guidance', () => b2.cvOutlineText()),
  simple('letter', 'TOOLS', 'Formal letter format: .letter permission', (ctx) => b2.letterText(ctx.args[0])),

  // Money / life
  simple('profitcalc', 'TOOLS', 'Profit calculator: .profitcalc 700 1000', (ctx) => b2.profitCalcText(ctx.args)),
  simple('discountcalc', 'TOOLS', 'Discount calculator: .discountcalc 10000 20', (ctx) => b2.discountCalcText(ctx.args)),
  cmd('expenses', [], 'TOOLS', 'Your saved expenses list', async (ctx) => {
    const mine = loadSettings().v4Expenses?.[ctx.sender] || [];
    if (!mine.length) return ctx.reply('🧾 No expenses saved yet.\nAdd one: .expense 500 transport');
    const total = mine.reduce((sum, e) => sum + e.amount, 0);
    const recent = mine.slice(-15).reverse()
      .map((e) => `• ${naira(e.amount)} — ${e.item} (${new Date(e.at).toDateString()})`).join('\n');
    return ctx.reply(`🧾 *Your Expenses (${mine.length})*\nTotal saved: *${naira(total)}*\n\n${recent}`);
  }),
  simple('budget', 'TOOLS', 'Budget split helper: .budget 50000', (ctx) => b2.budgetText(ctx.args)),
  simple('recipe', 'TOOLS', 'Simple recipes: .recipe jollof', (ctx) => b2.recipeText(ctx.args[0])),
  simple('workout', 'TOOLS', 'No-equipment workout: .workout 15', (ctx) => b2.workoutText(ctx.args)),
  simple('daysuntil', 'TOOLS', 'Countdown to a date: .daysuntil 2027-12-25', (ctx) => b2.daysUntilText(ctx.args[0])),
  cmd('passwordgen', [], 'TOOLS', 'Strong password suggestion (not stored)', async (ctx) => {
    if (ctx.isGroup) return ctx.reply('🔐 Use .passwordgen in private chat so nobody else sees your password.');
    return ctx.reply(b2.passwordGenText(ctx.args[0]));
  }),

  // Fun / names
  simple('proverb', 'FUN', 'Nigerian/African proverb + meaning', () => b2.proverbText()),
  simple('affirmation', 'FUN', 'Daily affirmation', () => b2.affirmationText()),
  simple('debate', 'FUN', 'Debate topic + starters', () => b2.debateText()),
  simple('thisorthat', 'FUN', 'This-or-that group prompt', () => b2.thisOrThatText()),
  simple('mostlikely', 'FUN', 'Clean most-likely-to prompt', () => b2.mostLikelyText()),
  simple('nickname', 'FUN', 'Nickname ideas: .nickname Mubarak', (ctx) => b2.nicknameText(ctx.text)),
  simple('teamname', 'FUN', 'Team name ideas: .teamname gaming', (ctx) => b2.teamNameText(ctx.args[0])),

  // Menus / premium status
  simple('menustore', 'STORE', 'Store menu', () =>
    '🎮 *Store Menu*\n.store · .products · .product · .services · .prices · .order · .myorder\n.paydetails · .paid · .proof · .faqstore · .storelink\n.data · .dataprices · .buydata · .airtime · .buyairtime\n.sensitivity · .rankup · .rankcalc · .diamonds · .buydiamonds · .website'),
  simple('menuff', 'STORE', 'Free Fire menu', () =>
    '🎮 *Free Fire Menu*\n.sensitivity · .tweak (premium) · .rankup · .rankcalc · .diamonds · .buydiamonds\n.ffname · .squadname · .clanname · .ffcombo · .ffweapon · .ffmap\n.ffchallenge · .ffquiz · .ffsettings · .hud · .customroom · .tournament · .gear'),
  simple('menubusiness', 'TOOLS', 'Business menu', () =>
    '💼 *Business Menu*\n.website · .botservice · .quote (premium) · .invoice (premium)\n.receipttext (premium) · .productdesc (premium) · .pricelist (premium)\n.businessname · .slogan · .caption · .hashtags · .thankcustomer · .bio'),
  simple('menustudy', 'TOOLS', 'School/study menu', () =>
    '🎓 *Study Menu*\n.schoolhelp · .admission · .studyplan · .jambquiz · .waecquiz\n.necoquiz · .englishquiz · .explain · .formula · .essayoutline\n.examcountdown · .siweshelp · .cvoutline · .letter · .mailschool'),
  simple('menupremium', 'PREMIUM', 'Premium menu and prices', () =>
    `👑 *Premium Menu*\n.tweak · .invoice · .receipttext · .productdesc · .pricelist · .remind\n\nPremium: ₦1,000/30 days · ₦2,500/90 days · ₦7,500 lifetime\nPay OPay ${config.payments.general[0].number} (${config.payments.general[0].name}), send screenshot to ${config.store.whatsapp}, then .redeem your code.\nCheck yours: .checkpremium`),
  simple('new', 'GENERAL', 'V4 new daily-work commands', () =>
    `🆕 *V4 Daily-Work Commands*\n${NEW_COMMANDS.map((n) => `.${n}`).join(' · ')}\n\nDaily work in seconds: store, data, school, business, games, money and groups.\nBatch 3: .todo .notes .reminders .timetable .afk .giveaway .event .checkin .birthday .wordchain .wordle .post .summary .forecast .setcmd + owner ops.`),
  cmd('checkpremium', [], 'PREMIUM', 'Check your premium status/expiry', async (ctx) => {
    if (ctx.isOwner) return ctx.reply('👑 You are the bot owner — premium access is always on for you.');
    const exp = loadSettings().premium?.[ctx.sender];
    if (exp && exp > Date.now()) {
      const until = exp - Date.now() > 3650 * 86400000 ? 'lifetime 👑' : `until ${new Date(exp).toDateString()}`;
      return ctx.reply(`👑 *Premium active* — ${until}. Enjoy .tweak and premium tools!`);
    }
    return ctx.reply(`👑 No active premium on this number.\nPremium: ₦1,000/30 days · ₦2,500/90 days · ₦7,500 lifetime\nPay OPay ${config.payments.general[0].number} (${config.payments.general[0].name}), send screenshot to ${config.store.whatsapp}, then .redeem your code.`);
  }),
];
