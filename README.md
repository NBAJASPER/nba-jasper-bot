# 🎮 NBA JASPER BOT

Original WhatsApp MD-style bot for **NBA JASPER TECH STORE** — `.menu` with categories, store prices, group tools, games, fun, tools and owner controls.

**Owner:** NBAJASPER · **Store:** https://nba-jasper-tech-store.neocities.org/ · **TikTok:** @nba_jasper

## 🚀 Deploy your own bot online (free)

Anybody fit deploy their own copy:

1. **Fork / download this repo:** https://github.com/NBAJASPER/nba-jasper-bot
2. **Free panel:** create free Node.js deployment for [Bot-Hosting](https://bot-hosting.net/whatsapp-bot-hosting) (256MB free, renew every 4 days), upload this code or connect GitHub, set environment variables `OWNER_NUMBER`, `PAIRING_NUMBER` (your spare number, country code, digits only), `MODE=private`, then start. Pairing code go show for console — enter am for WhatsApp → Linked devices → Link with phone number.
3. **Your PC / Termux / VPS:** follow Setup below (`npm install && npm start`).

No pair your number for any third-party "free bot" pairing website. Deploy your own copy from this repo instead.

## ⚠️ IMPORTANT WARNING — READ FIRST

- This na **unofficial bot**. E break WhatsApp Terms of Service, and WhatsApp **fit ban the number** wey you pair.
- **Use spare number first test am. No pair your main store number (0901 080 9436) until you understand the risk.**
- **No pair your number for any "free bot" website** (EmmyHenz, Queen Abims type sites). Person wey get that site fit control your WhatsApp account.
- Bot default mode na **private** — only owner fit trigger am. That one reduce ban risk. Public mode increase risk.
- No use am spam or broadcast. Broadcast command dey disabled on purpose.
- You dey run this bot at your own risk.

## Wetin you need

- Node.js 18 or newer (https://nodejs.org)
- One spare WhatsApp number for pairing test
- Somewhere bot go run: your PC, Android phone with Termux, or panel/VPS

## Setup (PC / VPS / panel)

```bash
# 1. Unzip, enter folder
cd nba-jasper-bot

# 2. Copy config example
cp .env.example .env

# 3. Edit .env (BOT_NAME, OWNER_NUMBER, PAIRING_NUMBER)
#    OWNER_NUMBER = your own number with country code, e.g. 2349010809436
#    PAIRING_NUMBER = spare number to pair, e.g. 23480xxxxxxxx
#    Leave PAIRING_NUMBER empty if you wan scan QR instead.

# 4. Install + start
npm install
npm start
```

**Pairing code way:** bot go print code for terminal. For the spare phone: WhatsApp → Settings → Linked devices → Link a device → **Link with phone number** → enter code sharp sharp (e dey expire quick).

**QR way:** leave `PAIRING_NUMBER` empty, scan QR wey show for terminal: WhatsApp → Linked devices → Link a device → scan.

Session go save for `./session` folder. No share that folder with anybody — na your login be that.

## Setup (Termux for Android)

```bash
pkg update && pkg install nodejs git
# copy/unzip bot folder enter Termux, then:
cd nba-jasper-bot
cp .env.example .env
nano .env        # edit numbers, save
npm install
npm start
```

Keep Termux open / allow background activity, or bot go sleep when phone lock.

## Panel / VPS deploy

Upload zip, set start command `npm start`, Node 18+. Add `.env` values for panel environment settings if panel no allow .env file. Use pm2 if you get VPS:

```bash
npm install -g pm2
pm2 start index.js --name nba-jasper-bot
pm2 save
```

## Config (.env)

| Setting | Meaning |
|---|---|
| `BOT_NAME` | Name wey show for menu |
| `OWNER_NAME` | Your name |
| `OWNER_NUMBER` | Your number, country code, no `+` |
| `PREFIX` | Command prefix, default `.` |
| `MODE` | `private` (only owner, safest) / `self` (only bot number) / `public` (everybody, riskier) |
| `PAIRING_NUMBER` | Spare number to pair, or empty for QR |
| `OPENAI_API_KEY` | Optional, make `.ai` work |

Store prices/accounts dey for `config.js` + `lib/store.js` — edit there when price change.

## Commands

Type `.menu`, then reply with number to open category.

- **GENERAL:** `.menu .ping .uptime .alive .owner .joke .fact .quote .8ball .weather .jid .pair .script`
- **STORE:** `.store .sensitivity .rank .diamonds .data .gear .website .pay`
- **GROUP:** `.groupinfo .admins .tagall .hidetag .promote .demote .kick .grouplink .antilink .welcome`
- **FUN/GAMES:** `.truth .dare .compliment .pickup .rps .quiz .ttt`
- **ANIMALS/ANIME:** `.cat .dog .waifu .neko`
- **ECONOMY:** `.balance .daily`
- **TOOLS:** `.qr .calc .translate` (+ `.sticker .toimg .tts` stubs wey explain wetin to install)
- **AI/MEDIA:** `.ai` (need API key), `.imagine .play .tiktok` stubs (downloader no dey, on purpose)
- **OWNER:** `.mode .autoread .autotyping .anticall .settings .restart .broadcast` (disabled)

Group admin commands need bot to be group admin, and na only admin/owner fit use them.

## Safety design

- Default **private mode**, rate-limit (1 command / 1.5s per person)
- No view-once bypass, no stalk/doxx, no fake-message commands, no bulk spam
- Calculator use safe parser, no `eval()`
- Session + `.env` dey gitignored

## Troubleshooting

- **Bot log out:** delete `session` folder, start again, pair fresh.
- **Pairing code expire:** restart bot get new code, enter am immediately.
- **Command no respond:** check MODE — for private, na only OWNER_NUMBER fit trigger. Check prefix na `.`
- **Group command fail:** make bot admin for the group.

---
Built for NBA JASPER TECH STORE · https://nba-jasper-tech-store.neocities.org/ · TikTok @nba_jasper
