# NBA JASPER BOT V4 — Batch 1 (launch-priority 30)

Status: implemented locally, tested, **not deployed**. No coordinator/Railway
restart, no session touched. This folder is not a git repository, so this is
an uncommitted working-tree diff (pre-change snapshot:
`/tmp/nba-jasper-bot-before-v4-batch1.tgz`).

## Count (verified locally)

- Before: **401** unique commands (702 names incl. aliases)
- After: **421** unique commands (721 names incl. aliases)
- Net: **+20** new/promoted names, 0 duplicate names, 0 alias/name collisions
- All 30 launch-priority commands now resolve to real command names.

> Local copy predates the live 403 build (e.g. live already has `.tweak`).
> Before deploying, diff this batch against the live registry so nothing
> already live is duplicated; announce only the verified live count.

## The 30

Already existed, improved: `.store` `.prices` `.order` (now `.order
sensitivity` shortcut + medium/high step) `.myorder` `.data` `.diamonds`
`.sensitivity` `.website` `.quote` (motivational kept; `.quote website
business` = premium quotation) `.caption` (topic-aware, random fallback kept).

New (17): `.paydetails` `.dataprices` `.buydata` `.tweak` (premium)
`.ffname` `.squadname` `.ffchallenge` `.invoice` (premium) `.receipttext`
(premium) `.productdesc` (premium) `.studyplan` `.jambquiz` `.waecquiz`
`.splitbill` `.savecalc` `.expense` `.note`

Promoted from alias to real command (3): `.airtime` `.rankup` `.remind`
(premium, reuses existing schedule store/timer).

Also fixed: `.version` now reports v4.0.0 with the real registry count
(was hardcoded "v3.0.0 — 380 Commands"); stale ₦5,000 sensitivity price
replaced everywhere in code with Medium ₦2,000 / High ₦7,000; diamond pack
prices added; website promo dated 1 February 2027.

Safety: no view-once, spam, hacks, fake prices/receipts, or leaked exam
questions (quiz bank is original). `.buydata` only produces an order
summary + proof format; fulfilment still needs confirmed payment proof +
number + network + plan. Notes/expenses/reminders are capped
(30 / 100 / 10 per user). Handler change is additive only
(`ctx.commandCount`); Baileys/session safeguards untouched.

## Files

New: `lib/v4daily.js` (pure logic), `commands/v4daily.js`,
`tests/v4daily.test.js`, this file.
Edited: `commands/index.js`, `commands/store.js`, `commands/order.js`,
`commands/general.js`, `commands/premium.js`, `commands/extra-fun.js`,
`commands/extra-misc.js`, `lib/store.js`, `lib/orders.js`,
`lib/settings.js` (v4Notes/v4Expenses defaults), `lib/handler.js`
(commandCount only), `package.json` (4.0.0 + test script).

## Tests

- `npm run check` — all files OK
- `npm test` — 12/12 pass (registry uniqueness + all-30, premium gates,
  data summary/proof, calculators, quiz answer flow, quote/invoice/receipt,
  tweak, study plan, current prices, order shortcut end-to-end, smoke run
  of all 20 new/promoted commands, version/quote/caption/prices)
- Menu generation + handler import smoke OK (421 commands)

## Next batches (remaining plan names: 101 missing + 7 alias-only)

Batch 2 — daily usefulness (text/static, no new dependency):
`.product` `.services` `.paid` `.storelink` `.faqstore` `.buyairtime`
`.network` `.databalance` `.airtimebalance` `.datacode` `.proof`
`.datafaq` `.buydiamonds` `.clanname` `.ffcombo` `.ffweapon` `.ffmap`
`.ffquiz` `.ffsettings` `.hud` `.customroom` `.tournament` `.botservice`
`.businessname` `.slogan` `.thankcustomer` `.bio` `.necoquiz`
`.englishquiz` `.essayoutline` `.explain` `.formula` `.examcountdown`
`.siweshelp` (legitimate support only) `.cvoutline` `.letter`
`.profitcalc` `.discountcalc` `.expenses` `.budget` `.recipe` `.workout`
`.daysuntil` `.passwordgen` `.proverb` `.affirmation` `.debate`
`.thisorthat` `.mostlikely` `.nickname` `.teamname` `.menustore` `.menuff`
`.menubusiness` `.menustudy` `.menupremium` `.new` `.checkpremium`
plus promoting alias-only `.products` `.rankcalc` `.pricelist` `.hashtags`.
School mail (`.mailschool`) only with user-provided addresses + explicit
confirmation before any send.

Batch 3 — small-state group/productivity (caps, expiry, admin checks):
`.afk` `.giveaway` `.event` `.events` `.checkin` `.attendance`
`.teamshuffle` `.pickmember` `.birthday` `.birthdays` `.wordchain`
`.wordle` `.emojiquiz` `.flagquiz` `.todo` (+`.todos`/`.donetodo`),
`.notes`/`.delnote`, `.reminders`/`.cancelremind`, `.timetable`,
owner ops `.datastatus` `.setdataprice` `.pendingdata` `.donedata`
`.setprice` `.setpromo` `.setpaydetails` `.pendingorders` `.doneorder`
`.saleslog`.

Batch 4 — premium business/media after isolated tests:
`.post` `.replycustomer` `.catalogtext` `.followup` `.flyertext`
`.summary` `.setcmd` `.listcmd` `.delcmd` `.forecast` (cached API)
`.tovid` `.togif` `.tovoice` `.tomp3` `.captionimg` `.quoteimg`
`.compressimg` — feature-flag each, media size/duration caps, temp cleanup,
test on a non-coordinator worker first, warn NBA before touching the live
coordinator, never redeploy Railway casually (sessions wipe).

---

# Batch 2 — daily usefulness + school (2027-01-01)

Status: implemented locally, tested, **not deployed**. No coordinator/Railway
restart, no session touched. Pre-change snapshot:
`/tmp/nba-jasper-bot-before-v4-batch2.tgz`.

## Count (verified locally)

- Before batch 2: **421** unique (721 names incl. aliases)
- After batch 2: **486** unique (783 names incl. aliases)
- Net batch 2: **+65** real names, 0 duplicates, 0 alias/name collisions
- Batch 1+2 combined vs local base: 401 → 486 (**+85**)
- Live health (read-only check 2027-01-01, Railway `/health`): **403**
  commands, worker role, 0 sessions on that worker. Health exposes a count
  only, not the live registry names, so an exact name-level live diff was
  not possible from here.

## What shipped in batch 2 (65)

Store/data (17): `.products` `.product` `.services` `.paid` `.storelink`
`.faqstore` `.buyairtime` `.network` (porting warning) `.databalance`
`.airtimebalance` `.datacode` (unified USSD *310#/*311#/*312#/*323#)
`.proof` `.datafaq` `.buydiamonds` `.rankcalc` `.pricelist` (premium,
seller format) `.hashtags`. Promoted from alias-only: products, rankcalc,
pricelist, hashtags (old aliases removed from gear/starcalc/prices/hashtag).

Free Fire (9): `.clanname` `.ffcombo` `.ffweapon` `.ffmap` `.ffquiz`
`.ffsettings` `.hud` `.customroom` `.tournament` (bracket generator).

Business (5): `.botservice` `.businessname` `.slogan` `.thankcustomer` `.bio`.

School (14): `.schoolhelp` `.admission` `.mailschool` `.necoquiz`
`.englishquiz` `.essayoutline` `.explain` `.formula` `.examcountdown`
`.siweshelp` `.cvoutline` `.letter` + quiz/outline guidance. Practice
questions original; SIWES legitimate support only; admission guidance
warns against paying for admission or sharing JAMB password/OTP.

`.mailschool` safety: user provides sender + school recipient + subject +
message (pipe format). Bot validates both emails, shows a **NOT SENT**
draft, requires explicit `.mailschool confirm` (or `cancel`, 10-minute
expiry, per-sender in-memory draft). There is deliberately **no mail
transport and no credential handling** — after confirmation the user copies
the final text and sends it from their own email. The bot never asks for
an email password and nothing is sent by the bot.

Money/life (9): `.profitcalc` `.discountcalc` `.expenses` (reads batch-1
expense store) `.budget` `.recipe` `.workout` (safety note) `.daysuntil`
`.passwordgen` (crypto-random, not stored, private-chat only).

Fun/names (7): `.proverb` `.affirmation` `.debate` `.thisorthat`
`.mostlikely` `.nickname` `.teamname`.

Menus/status (7): `.menustore` `.menuff` `.menubusiness` `.menustudy`
`.menupremium` `.new` `.checkpremium` (own expiry; owner always premium;
deploying an instance still does not grant premium).

## Files

New: `lib/v4batch2.js`, `commands/v4batch2.js`, `tests/v4batch2.test.js`.
Edited: `commands/index.js` (register batch 2), `commands/store.js`,
`commands/extra-fun.js`, `commands/extra-misc.js` (promoted aliases
removed), `package.json` (test script runs both suites),
`tests/v4daily.test.js` (fixed flaky quiz test: it brute-forced letters
against a fresh random question each time and could score 0 or 2 wins;
now answers the exact bank question asked).

## Tests

- `npm run check` — all files OK
- `npm test` — **20/20 pass** (12 batch-1 + 8 batch-2: registry
  uniqueness/collisions, price/validation, calculators, passwordgen
  group refusal, mailschool draft→confirm/cancel/no-send, school safety
  lines, checkpremium, smoke reply from all 65 batch-2 commands)

## Remaining plan commands (local diff vs v4-daily-commands.md tables)

178 table names: 43 missing + 3 alias-only (`.mathquiz`→math,
`.loancalc`→loan, `.age` alias). Plus 6 slash-row names missing:
`.todos` `.donetodo` `.notes` `.delnote` `.reminders` `.cancelremind`.
Total remaining: **49 missing + 3 alias-only**.

Batch 3 (small-state/owner): `.datastatus` `.setdataprice` `.pendingdata`
`.donedata` `.timetable` `.afk` `.giveaway` `.event` `.events` `.checkin`
`.attendance` `.teamshuffle` `.pickmember` `.birthday` `.birthdays`
`.wordchain` `.wordle` `.emojiquiz` `.flagquiz` `.todo` `.todos`
`.donetodo` `.notes` `.delnote` `.reminders` `.cancelremind` `.setprice`
`.setpromo` `.setpaydetails` `.pendingorders` `.doneorder` `.saleslog`.
Note: `.setrules` `.rules` `.poll` `.tagadmins` already exist locally.

Batch 4 (premium/media/API): `.post` `.replycustomer` `.catalogtext`
`.followup` `.flyertext` `.summary` `.forecast` `.tovid` `.togif`
`.tovoice` `.tomp3` `.captionimg` `.quoteimg` `.compressimg` `.setcmd`
`.listcmd` `.delcmd`. (`.resizeimg` already exists locally.)

## Deployment diff risks vs live 403 — READ BEFORE DEPLOYING

1. **Do not deploy this folder wholesale.** Local `package.json` still
   pins the old `@vansnowi/baileys 1.5.9` fork; live was migrated to
   upstream `@whiskeysockets/baileys 7.3.1` on 2026-12-30. Port batch 1+2
   files onto the live codebase instead.
2. Local base was 401, live is 403 — live already has at least 2 names
   this copy lacked (e.g. `.tweak` was live before batch 1). Merged count
   will not be a clean 486 or 403+85 until diffed name-by-name against
   the live registry; announce only the verified merged count.
3. Local premium flags may lag live decisions (e.g. `.save`/`.saved`/
   `.delsaved` are premium-gated locally but were made free for all live).
   Reconcile premium/free flags during the port; deploying must not
   auto-grant premium.
4. `config.channelLink` is env-driven and empty locally; menus/status
   copy must keep the official channel link on live.
5. Prices in batch 1+2 come from the 2026-12-31 known list — recheck
   store/data/diamond prices on deploy day.
6. Test on a non-coordinator worker first, warn NBA before touching the
   coordinator, never redeploy Railway casually (ephemeral sessions wipe,
   users must re-pair). Health-check sessions/inbound/disk/memory/count
   before and after.

---

# Batch 3 — capped state, owner ops, premium business/media (2027-01-01)

Status: implemented locally, tested, **not deployed**. No coordinator/Railway
restart, no session touched, nothing pushed. Pre-change snapshot:
`/tmp/nba-jasper-bot-before-v4-batch3.tgz`.

## Count (verified locally)

- Before batch 3: **486** unique (783 names incl. aliases)
- After batch 3: **538** unique (832 names incl. aliases)
- Net: **+52** = all 49 remaining missing + 3 promoted alias-only
  (`.mathquiz` `.loancalc` `.age`; old aliases removed from
  math/loan/agecalc). 0 duplicates, 0 alias/name collisions.
- Remaining from the 178-name daily plan + slash rows: **0 missing**.
  Local total vs local base: 401 → 538 (+137). Do NOT announce 538 live:
  live is 403 on a different codebase (see port plan).

## What shipped (52)

Productivity: `.todo` `.todos` `.donetodo` (cap 30) `.notes` `.delnote`
`.reminders` `.cancelremind` (premium, uses existing schedules)
`.timetable` (cap 30 rows, clear path).
Group: `.afk` (handler replies once/10min when mentioned, `.afk off`)
`.giveaway` (admin start/pick, join, cap 500, expiry) `.event` `.events`
(admin create, cap 20/chat) `.checkin` `.attendance` (admin list, old
days pruned) `.teamshuffle` `.pickmember` (admin, mentioned only, no
mass-tag) `.birthday` `.birthdays` (opt-in DD-MM, delete path).
Games: `.wordchain` `.wordle` (6 tries) `.emojiquiz` `.flagquiz`
(in-memory, capped maps).
Premium business: `.post` `.replycustomer` `.catalogtext` `.followup`
`.flyertext` `.summary` (extractive, quoted text supported, no AI claim)
`.setcmd` `.listcmd` `.delcmd` (premium + instance-owner only, cap 20,
reserved/real command names refused, text-only no code execution;
handler invokes custom trigger only when no real command matches).
Free: `.forecast` (wttr.in 3-day, graceful failure).
Premium media: `.tovid` `.togif` `.tovoice` `.tomp3` (ffmpeg execFile,
15MB input cap, 60s timeout, temp dir always removed, `V4_MEDIA=0`
kill-switch, clear ffmpeg-missing message) `.captionimg` `.quoteimg`
`.compressimg` (sharp, size report).
Owner ops (ownerOnly): `.datastatus` (pauses `.buydata` honestly)
`.setdataprice` (wired into `.dataprices`/`.buydata`) `.pendingdata`
`.donedata` `.pendingorders` `.doneorder` `.saleslog` (from
bot-captured orders only, labelled not accounting) `.setprice`
`.setpromo` (expiry-aware, shown in `.prices`) `.setpaydetails`
(wired into `.paydetails`).

Files: new `lib/v4batch3.js`, `commands/v4batch3.js`,
`tests/v4batch3.test.js`. Edited: `commands/index.js`,
`commands/fun.js`, `commands/extra-tools.js`, `commands/extra-misc.js`
(prices overrides/promo), `commands/v4batch2.js` (.new list),
`lib/settings.js` (batch-3 defaults), `lib/orders.js`
(allOrders/markOrderDone), `lib/handler.js` (AFK mention + custom
command, additive), `lib/v4daily.js` (owner overrides/paused data),
`package.json` (test script).

Tests: `npm run check` OK; `npm test` **28/28 pass** (12+8+8).
ffmpeg argument sets for tovoice/tovid/togif verified manually on
generated media; the Baileys download path itself was not live-tested.

## Live codebase / port plan (investigated, nothing pushed/deployed)

- Live repo: `github.com/NBAJASPER/nba-jasper-bot`, cloned read-only to
  `/tmp/nba-live` for text comparison; HEAD at investigation time was
  the 2026-12-31 placeholder-resend fix. It pins upstream
  `@whiskeysockets/baileys 7.3.1`, version 3.0.0, and has
  `commands/premium-extra.js` which local lacks. The Agensi copy
  (`~/workspace/agensi/nba-jasper-bot`) also pins 7.3.1 but is an older
  packaged snapshot — not the deploy source.
- Local `~/workspace/nba-jasper-bot` is not a git repo and still pins
  the old `@vansnowi/baileys 1.5.9` fork. **Never deploy this folder
  wholesale and never copy its package.json/lockfile over live.**
- Static-name text parse: live 302 `cmd('name',[...])` names vs local
  377 — both undercount generated commands (live health = 403, local
  registry = 538), so a name-level merged count cannot be derived from
  text alone. Live-only static name found: `.autoviewstatus` (free);
  live `.tweak` already exists (batch-1 local `.tweak` would duplicate)
  and live `.save/.saved/.delsaved` are free (`premium:false`) while
  local gates differ — reconcile flags, deploying must not grant premium.
- Port steps: (1) branch from live HEAD in a real clone; (2) copy only
  `lib/v4*.js`, `commands/v4*.js`, `tests/v4*.test.js`; (3) hand-apply
  the small edits (index registration, settings defaults, orders
  exports, handler AFK/custom/commandCount, alias removals, prices
  overrides, version text) onto live files — do not overwrite live
  handler/settings/premium/store wholesale; (4) drop/merge local
  `.tweak` in favour of live's; (5) run check/test on the branch,
  print merged registry count + duplicate/collision report; (6) deploy
  to one non-coordinator worker, health-check count/sessions/inbound/
  disk/memory, smoke-test new commands with a spare number; (7) only
  then, with NBA warned, roll to other workers/coordinator. Never
  redeploy Railway casually (ephemeral sessions wipe → re-pair).
- Blockers: no live registry name list is exposed (health = count
  only), so merged count is unverified until step 5; ffmpeg/sharp
  availability varies per free host (media commands degrade with a
  clear message, `V4_MEDIA=0` disables); forecast depends on wttr.in;
  prices must be rechecked on deploy day; custom-command/AFK handler
  hooks must be re-applied carefully on live handler safeguards
  (LID/self/dedupe/age logic untouched locally and must stay so).

---

# Port onto live codebase (2027-01-01, branch v4-daily, local only)

User approved processing/testing the cloned live repo. 3-way merge
(pre-V4 snapshot as base) onto live HEAD 8abddf9; 6 conflicts resolved
(live no-prefix handler kept + V4 AFK inside it; V4 prices/wording kept).
Local duplicate `.tweak` dropped — live premium `.tweak` kept.
Free flags preserved: `.save/.saved/.delsaved/.autoviewstatus` premium:false.
No auto-premium change. Baileys `@whiskeysockets/baileys 7.3.1` preserved;
stale package-lock (pinned 1.5.9) regenerated to 7.3.1, version 4.0.0.

Merged registry (verified): **539 unique commands**, 833 names incl.
aliases, 0 duplicate names, 0 alias/name collisions. One pre-existing
live alias duplicate: `updates` on both `.channel` and `.changelog`
(effective: changelog, last registered) — left unchanged.
403 live + 136 net new = 539. Do not announce 539 live until deployed
and health-verified.

Tests: `npm run check` OK; `npm test` **28/28 pass**; menu/handler
import smoke OK. `npm install --ignore-scripts` used (sharp native
script not exercised). Nothing pushed/deployed/restarted; coordinator,
Railway and workers untouched, no sessions touched.

Safest first deploy: one non-coordinator worker with no/low sessions
(e.g. SnapDeploy old-commit worker or Render), health-check count=539,
sessions/inbound/disk/memory, smoke .ping/.menu/.version/.schoolhelp/
.mailschool with spare number, then other workers, coordinator last
with NBA warned. Never push main casually — Railway/SnapDeploy may
auto-deploy and Railway redeploy wipes ephemeral sessions.
