# 🎮 NBA JASPER BOT

![NBA JASPER BOT](assets/menu-banner.webp)

**v3.0.0 — 386 Commands Edition** 🔥 386 commands · Naruto/Itachi banner menu · anime reactions · maker & audio effects · guided store orders · group protection · economy & levels · AI tools · premium · easy pairing server

Original WhatsApp MD-style bot for **NBA JASPER TECH STORE** — `.menu` with categories, store prices, group tools, games, fun, tools and owner controls.

**Owner:** NBAJASPER · **Store:** https://nba-jasper-tech-store.neocities.org/ · **TikTok:** @nba_jasper

## 🚀 Easiest way: pairing site (enter number → get code → bot online)

No Session ID, no zip, no setup for users. The owner deploys the pairing server once and shares the link:

1. User opens the pairing page and enters their WhatsApp number with country code.
2. The page shows an 8-character pairing code.
3. User enters it in WhatsApp → Settings → Linked devices → Link a device → **Link with phone number**.
4. Done — the bot stays online on the server. Send `.menu` in WhatsApp and it replies immediately.

### Run the pairing server (owner)

```bash
npm install
npm run pair        # uses PORT env, default 3000
```

Environment variables: `PORT`, `MAX_SESSIONS` (default 20), `ADMIN_TOKEN` (secret, for listing/removing sessions).

Deploy it once on a panel/VPS that stays online (for example a free [Bot-Hosting](https://bot-hosting.net/whatsapp-bot-hosting) Node deployment, renewing the free plan every 4 days), share the link, and users just pair. Paired sessions are stored in `pairing/sessions/<number>/` (gitignored) and auto-resume when the server restarts. Each paired user owns their instance (private mode by default, they are the owner of their bot).

**Resources:** every online session uses RAM. A free 256MB panel only fits a few users — use a bigger server for many users and raise `MAX_SESSIONS`.

**Security:** the pairing server operator hosts everyone's sessions, so only pair on a pairing site you trust, and only share your pairing link with people who trust you. Admin endpoints (`GET /admin/sessions`, `DELETE /admin/sessions/:number`) need the `x-admin-token` header; numbers are never listed publicly.

## 🚀 Deploy your own single bot (free)

Anyone can also deploy their own copy:

1. **Fork / download this repo:** https://github.com/NBAJASPER/nba-jasper-bot
2. **Free panel:** create a free Node.js deployment on [Bot-Hosting](https://bot-hosting.net/whatsapp-bot-hosting) (256MB free, renew every 4 days), upload this code or connect GitHub, set environment variables `OWNER_NUMBER`, `PAIRING_NUMBER` (your spare number, country code, digits only), `MODE=private`, then start. The pairing code will appear in the console — enter it in WhatsApp → Linked devices → Link with phone number.
3. **Your PC / Termux / VPS:** follow Setup below (`npm install && npm start`).

Do not pair your number on any third-party "free bot" pairing website you do not trust. Use your own pairing server or deploy your own copy from this repo instead.

## ⚠️ IMPORTANT WARNING — READ FIRST

- This is an **unofficial bot**. It breaks WhatsApp's Terms of Service, and WhatsApp **can ban the number** you pair.
- **Test with a spare number first. Do not pair your main store number (0901 080 9436) until you understand the risk.**
- **Do not pair your number on any "free bot" website** (EmmyHenz, Queen Abims type sites). The person who owns that site can control your WhatsApp account.
- The bot's default mode is **private** — only the owner can trigger it. This reduces ban risk. Public mode increases risk.
- Do not use it for spam or broadcasts. The broadcast command is disabled on purpose.
- You run this bot at your own risk.

## What you need

- Node.js 18 or newer (https://nodejs.org)
- One spare WhatsApp number for the pairing test
- Somewhere for the bot to run: your PC, Android phone with Termux, or panel/VPS

## Setup (PC / VPS / panel)

```bash
# 1. Unzip, enter folder
cd nba-jasper-bot

# 2. Copy config example
cp .env.example .env

# 3. Edit .env (BOT_NAME, OWNER_NUMBER, PAIRING_NUMBER)
#    OWNER_NUMBER = your own number with country code, e.g. 2349010809436
#    PAIRING_NUMBER = spare number to pair, e.g. 23480xxxxxxxx
#    Leave PAIRING_NUMBER empty if you want to scan a QR code instead.

# 4. Install + start
npm install
npm start
```

**Pairing code method:** the bot prints a code in the terminal. On the spare phone: WhatsApp → Settings → Linked devices → Link a device → **Link with phone number** → enter the code immediately (it expires quickly).

**QR method:** leave `PAIRING_NUMBER` empty and scan the QR code shown in the terminal: WhatsApp → Linked devices → Link a device → scan.

The session is saved in the `./session` folder. Do not share that folder with anyone — it is your login.

## Setup (Termux for Android)

```bash
pkg update && pkg install nodejs git
# copy/unzip the bot folder into Termux, then:
cd nba-jasper-bot
cp .env.example .env
nano .env        # edit numbers, save
npm install
npm start
```

Keep Termux open / allow background activity, or the bot will sleep when the phone locks.

## Panel / VPS deploy

Upload the zip, set the start command to `npm start`, Node 18+. Add the `.env` values in the panel environment settings if the panel does not allow a .env file. Use pm2 if you have a VPS:

```bash
npm install -g pm2
pm2 start index.js --name nba-jasper-bot
pm2 save
```

## Config (.env)

| Setting | Meaning |
|---|---|
| `BOT_NAME` | Name shown in the menu |
| `OWNER_NAME` | Your name |
| `OWNER_NUMBER` | Your number, country code, no `+` |
| `PREFIX` | Command prefix, default `.` |
| `MODE` | `private` (only owner, safest) / `self` (only bot number) / `public` (everyone, riskier) |
| `PAIRING_NUMBER` | Spare number to pair, or empty for QR |
| `OPENAI_API_KEY` | Optional, makes `.ai` work |

Store prices and accounts are in `config.js` + `lib/store.js` — edit there when prices change.

## Commands (386)

Type `.menu` to see everything in one straight list: the Naruto/Itachi anime legends banner image first, then every category and every command in order — no numbering and no reply-with-a-number step, just type the command you want. `.menu2` sends the same full list as text only. The list is sent in a few consecutive messages because WhatsApp limits message length.

- **GENERAL (25):** `.menu .ping .uptime .owner .joke .fact .quote .8ball .weather .jid .pair .script .menu2 .version .mypremium .support .donate .deploy .tutorial .faq .changelog .groupid .botinfo .commandcount .privacy`
- **STORE (21):** `.store .sensitivity .rank .diamonds .data .gear .website .pay .order .cancelorder .myorder .prices .promo .referral .carry1st .jforce .uidcheck .starcalc .datacalc .contact .delivery`
- **GROUP (39):** `.groupinfo .admins .tagall .hidetag .promote .demote .kick .grouplink .antilink .welcome .antispam .antibadword .antiparentabuse .parentwarns .resetparentwarn .goodbye .setwelcome .setgoodbye .warn .warnings .resetwarn .groupstats .mute .unmute .setgname .setgdesc .resetlink .antitag .rules .setrules .poll .vote .addmember .setgicon .membercount .tagadmins .onlinecount .delmessage .slowmode`
- **FUN (38):** `.truth .dare .compliment .pickup .wyr .nhie .ship .character .meme .pokemon .insult .flirt .shayari .advice .roast .praise .handsome .beautiful .smart .cool .cute .legendcheck .couple .checkme .tod .riddle .readmore .say .echo .husbu .dadjoke .pun .lovecheck .luck .mood .gamertag .caption .hashtag`
- **GAMES (27):** `.rps .quiz .tictactoe .hangman .math .trivia .dice .coinflip .slots .casino .guessnumber .scramble .anagram .memory .minesweeper .connect4 .dino .snake .puzzle .reaction .typingtest .blackjack .roulette .lottery .wheel .higherlower .capitals`
- **ANIMALS (16):** `.cat .dog .fox .panda .bird .koala .raccoon .kangaroo .whale .lion .tiger .elephant .monkey .rabbit .frog .penguin`
- **ANIME (34):** `.waifu .neko .shinobu .megumin .bully .cuddle .cry .hug .awoo .kiss .lick .pat .smug .bonk .yeet .blush .smile .wave .highfive .handhold .nom .bite .glomp .slap .kill .happy .wink .poke .dance .cringe .facepalm .husbando .kitsune .animequote`
- **ECONOMY (21):** `.balance .daily .shop .buy .inventory .work .transfer .leaderboard .profile .weekly .monthly .beg .deposit .withdraw .networth .rob .gamble .mine .fish .hunt .cooldowns`
- **TOOLS (60):** `.qr .calc .translate .sticker .toimg .attp .ttp .logo .fancy .reverse .emojimix .tts .lyrics .define .crypto .password .uuid .base64 .unbase64 .shorten .currency .km2miles .miles2km .kg2lb .lb2kg .c2f .f2c .timecity .date .agecalc .bmi .percentage .discount .loan .tipcalc .binary .unbinary .hex .unhex .morse .unmorse .urlencode .urldecode .jsonformat .md5 .sha256 .synonym .antonym .btcprice .ethprice .ipinfo .screenshot .carbon .textbold .textitalic .textmono .textbubble .textsquare .wordcount .randomcolor`
- **AI (12):** `.ai .imagine .imagine2 .gemini .aiwrite .aisummarize .aitranslate .aicode .aistory .aipoem .aiquote .aiadvice`
- **MEDIA (14):** `.play .tiktok .songsearch .movieinfo .animesearch .mangasearch .wallpaper .imagesearch .ytsearch .news .football .pinterest .tiktokinfo .iginfo`
- **MAKER (19):** `.logoneon .logofire .logoice .logogold .logopurple .brat .qc .wanted .jail .triggered .wasted .circlecrop .blurimg .grayimg .invertimg .sepiaimg .resizeimg .rotateimg .flipimg`
- **AUDIO (10):** `.bass .nightcore .slowed .reverb .echoaudio .robotvoice .chipmunk .deepvoice .fastaudio .reverseaudio`
- **PREMIUM (21):** `.premium .bluetick .receiptwatch .redeem .removebg .toanime .ocr .aipro .setreply .listreply .delreply .schedule .custommenu .save .saved .delsaved .ffcoach .pricealert .premiumsticker .voice .translatevoice`
- **OWNER (29):** `.antidelete .autostatus .autobio .alwaysonline .maintenance .setpp .block .unblock .joingroup .leavegroup .backup .mode .autoread .autotyping .anticall .restart .broadcast .settings .autoreply .premiumlist .addpremium .delpremium .ban .unban .blocklist .stats .setbotname .setprefix .gencode`

Free users get 3 `.imagine` and 3 `.logo` per day; premium is unlimited. Premium-only commands are listed under PREMIUM above. Group admin commands require the bot to be a group admin, and only admins/the owner can use them. Three warnings (`.warn`) removes a member. With `.antiparentabuse on`, anyone who abuses another person's parents is warned automatically (message deleted when the bot is admin); 3 parent-abuse warnings removes the member. Check with `.parentwarns @user`, reset with `.resetparentwarn @user`.


## ⌨️ Presence: autotyping, always online & blue tick

Owner-only toggles, separately for **group chat (gc)** and **private chat**:

- `.autotyping on/off` — both chat types · `.autotyping gc on/off` — groups only · `.autotyping private on/off` — private only (aliases: `group`, `dm`, `pc`) · `.autotyping status`
- `.alwaysonline on/off` — both · `.alwaysonline gc on/off` · `.alwaysonline private on/off` · `.alwaysonline status`
- `.bluetick on/off` — both · `.bluetick gc on/off` · `.bluetick private on/off` · `.bluetick status` (aliases `.autoreadblue`, `.readreceipts`) — **premium feature**: free users get the premium offer; the owner and premium users can toggle it. When on, incoming messages in that chat type are marked read, so the sender sees blue ticks. When off, the bot does not mark them read.
- `.receiptwatch on/off` · `.receiptwatch status` — **premium feature**: the bot listens for delivered/read receipt events on your sent messages and alerts you privately when a message is delivered or seen, even if you keep your own read receipts off. **Best effort only, not a guaranteed bypass:** WhatsApp may simply not send read events when read receipts are off, so some (or all) read alerts may never arrive.

- `.antidelete on/off` — both · `.antidelete gc on/off` · `.antidelete private on/off` · `.antidelete status` (alias `.antidel`) — **owner feature**: when someone deletes a message for everyone in an enabled chat type, the bot forwards the recovered text and media (pictures, videos, audio/voice notes, stickers and documents) privately to the owner (never back into the group). Only messages received while the bot is online, anti-delete is on for that chat type, and still in the in-memory cache (last 500 messages / 24 hours, media up to 16MB per file) can be recovered; messages sent while the bot was offline, view-once media, and your own deleted messages are not recovered.

Notes: autotyping shows "typing…" before the bot replies in the enabled chat type. WhatsApp "online" presence is global, not per chat, so always-online is best-effort — the bot sends "available" when a message arrives from an enabled chat type and keeps a heartbeat while either toggle is on. Blue tick interacts with the older global `.autoread`: if `.autoread` is ON, everything is marked read regardless of the bluetick toggles; turn `.autoread` off if you only want blue ticks in one chat type.

## 👑 Premium

Premium unlocks outstanding features: unlimited AI images and HD logos, background remover, anime style, OCR, Pro AI, Free Fire coach plans, business keyword auto-replies, scheduled messages, custom menu, saved vault, price alerts, premium stickers, multi-voice TTS and blue-tick read receipts and receipt-watch delivered/read alerts (best effort — WhatsApp may not send read events when read receipts are off, so alerts are not guaranteed).

**Pricing:** ₦1,000 / 30 days · ₦2,500 / 90 days · ₦7,500 lifetime.

**How to buy:**
1. Pay to **OPay 9150984798 (Mubarak Ibrahim)**.
2. Send the payment screenshot to the owner on WhatsApp **0901 080 9436**.
3. The owner sends you a one-time activation code (generated with `.gencode 30`).
4. Activate in the bot with `.redeem NBA-XXXX-XXXX`. Done — premium starts immediately.

Owner tools: `.gencode <days>` (36500 = lifetime), `.addpremium @user <days>`, `.delpremium @user`, `.premiumlist`. Premium expiry is stored in the data file. Background removal uses remove.bg if `REMOVE_BG_API_KEY` is set in `.env`; OCR uses OCR.space (free key works, or set `OCR_SPACE_API_KEY`).

## Safety design

- Default **private mode**, rate-limit (1 command / 1.5s per person)
- No view-once bypass, no stalk/doxx, no fake-message commands, no bulk spam
- The calculator uses a safe parser, no `eval()`
- Session, `data/`, `pairing/sessions/` + `.env` are gitignored
- Pairing server: rate limits, 10-minute unpaired expiry, `MAX_SESSIONS` cap, admin-token-only session list

## Troubleshooting

- **Bot logged out:** delete the `session` folder, start again, and pair fresh.
- **Pairing code expired:** restart the bot to get a new code and enter it immediately.
- **Command not responding:** check MODE — in private mode, only OWNER_NUMBER can trigger commands. Check the prefix is `.`
- **Group command failing:** make the bot an admin in the group.

---
Built for NBA JASPER TECH STORE · https://nba-jasper-tech-store.neocities.org/ · TikTok @nba_jasper

## Changelog

### v3.0.0 — 380 Commands Edition
- Expanded from 139 to **380 primary commands** (645 names including aliases) in 15 categories
- Anime reactions (hug, kiss, pat, bonk, dance...), animals, fun checks, 27 games
- 60 tools: currency/unit converters, morse/binary/hex, hashes, screenshot, carbon, text styles
- Maker: 5 logo styles, brat, quote card, wanted/jail/triggered/wasted posters, image effects (blur, grayscale, invert, sepia, circle crop...)
- Audio effects with ffmpeg: bass, nightcore, slowed, reverb, robot, chipmunk and more
- Economy+: weekly/monthly, bank deposit/withdraw, rob, gamble, mine/fish/hunt, cooldowns
- AI writing tools, media search (anime/manga/movie/news/football), store calculators (.starcalc, .datacalc, .uidcheck)
- Group: antitag, rules, polls, slowmode; Owner: maintenance mode, block/unblock, join/leave group, backup
- Menu stays one straight list with no numbers; long list is chunked across messages

### v2.1.0 — Premium Edition
- Premium system: OPay payment (₦1,000/30d, ₦2,500/90d, ₦7,500 lifetime), one-time activation codes (`.gencode` / `.redeem`), free daily limits for `.imagine`/`.logo`, premium unlimited
- Premium features: removebg, toanime, ocr, aipro, ffcoach, custom keyword auto-replies, scheduled messages, custom menu, saved vault, price alerts, premium stickers, multi-voice TTS

### v2.0.0 — Outstanding Edition
- Anime legends banner menu (`.menu` image + `.menu2` text)
- Easy pairing server (`npm run pair`): enter number → pairing code → bot online 24/7, multi-tenant, auto-resume on restart, no Session ID for users
- Guided store order flow (`.order`) with rank/data price calculation
- Store keyword auto-reply, group protection (antispam, antibadword, warnings, custom welcome/goodbye, mute, group settings)
- Economy+ (shop, inventory, work, transfer, leaderboard) and XP/levels/profile
- Real maker tools with sharp (sticker, toimg, attp/ttp, logo), fancy text, TTS, lyrics, dictionary, crypto, password/UUID/base64/shorten
- Free AI images (`.imagine`), more games/fun (hangman, math, wyr, nhie, ship, meme, pokemon)
- Premium system, bot ban list, stats, setbotname/setprefix
- Shared handler for single-bot and pairing-server modes; optional `SESSION_ID` restore for single-bot deploys

### v1.0.0
- First release: 60 commands, 12 categories, store commands, private mode default.
