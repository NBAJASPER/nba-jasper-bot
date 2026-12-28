# 🎮 NBA JASPER BOT

Original WhatsApp MD-style bot for **NBA JASPER TECH STORE** — `.menu` with categories, store prices, group tools, games, fun, tools and owner controls.

**Owner:** NBAJASPER · **Store:** https://nba-jasper-tech-store.neocities.org/ · **TikTok:** @nba_jasper

## 🚀 Deploy your own bot online (free)

Anyone can deploy their own copy:

1. **Fork / download this repo:** https://github.com/NBAJASPER/nba-jasper-bot
2. **Free panel:** create a free Node.js deployment on [Bot-Hosting](https://bot-hosting.net/whatsapp-bot-hosting) (256MB free, renew every 4 days), upload this code or connect GitHub, set environment variables `OWNER_NUMBER`, `PAIRING_NUMBER` (your spare number, country code, digits only), `MODE=private`, then start. The pairing code will appear in the console — enter it in WhatsApp → Linked devices → Link with phone number.
3. **Your PC / Termux / VPS:** follow Setup below (`npm install && npm start`).

Do not pair your number on any third-party "free bot" pairing website. Deploy your own copy from this repo instead.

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

## Commands

Type `.menu`, then reply with a number to open a category.

- **GENERAL:** `.menu .ping .uptime .alive .owner .joke .fact .quote .8ball .weather .jid .pair .script`
- **STORE:** `.store .sensitivity .rank .diamonds .data .gear .website .pay`
- **GROUP:** `.groupinfo .admins .tagall .hidetag .promote .demote .kick .grouplink .antilink .welcome`
- **FUN/GAMES:** `.truth .dare .compliment .pickup .rps .quiz .ttt`
- **ANIMALS/ANIME:** `.cat .dog .waifu .neko`
- **ECONOMY:** `.balance .daily`
- **TOOLS:** `.qr .calc .translate` (+ `.sticker .toimg .tts` stubs that explain what to install)
- **AI/MEDIA:** `.ai` (needs an API key), `.imagine .play .tiktok` stubs (no downloader, on purpose)
- **OWNER:** `.mode .autoread .autotyping .anticall .settings .restart .broadcast` (disabled)

Group admin commands require the bot to be a group admin, and only admins/the owner can use them.

## Safety design

- Default **private mode**, rate-limit (1 command / 1.5s per person)
- No view-once bypass, no stalk/doxx, no fake-message commands, no bulk spam
- The calculator uses a safe parser, no `eval()`
- Session + `.env` are gitignored

## Troubleshooting

- **Bot logged out:** delete the `session` folder, start again, and pair fresh.
- **Pairing code expired:** restart the bot to get a new code and enter it immediately.
- **Command not responding:** check MODE — in private mode, only OWNER_NUMBER can trigger commands. Check the prefix is `.`
- **Group command failing:** make the bot an admin in the group.

---
Built for NBA JASPER TECH STORE · https://nba-jasper-tech-store.neocities.org/ · TikTok @nba_jasper
