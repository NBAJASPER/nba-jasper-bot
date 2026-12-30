# Isolated upstream Baileys test plan

Goal: prove fork vs session. Do NOT touch main session ending 9436, do not deploy to coordinator, do not re-pair 9436 without explicit user approval.

## Setup (spare/worker only)
1. Clone repo to separate folder/worker, branch upstream-test.
2. package.json: @whiskeysockets/baileys latest upstream (remove npm:@vansnowi/baileys alias). npm install.
3. Fresh auth folder auth-upstream-test (never copy 9436 auth). Pair SPARE number only.
4. Same socket options: fetchLatestBaileysVersion, makeCacheableSignalKeyStore, Browsers.macOS Safari, syncFullHistory false, markOnlineOnConnect false, keepAlive 30000.
5. Log sanitized only: connection.update open/close code/receivedPendingNotifications, CB:ib/message/receipt counts, messages.upsert type/fromMe/kind. No text, no full numbers.

## Pass criteria
- receivedPendingNotifications true within 60s.
- Fresh DM notify <10s, reply sent.
- Sustained 10 min, no renudge needed.

## Decision
- Pass upstream + fail fork: migrate in branch, verify 403 commands, plan deploy preserving sessions with rollback.
- Fail both: session/app-state issue; discuss warned re-pair 9436 (risk pairing limits, downtime, auth cleared, registry preserved).
- Pass both: coordinator environment issue.

## Evidence 2026-12-30
Fork 1.5.9 open, pending false forever, backlog append only, fresh own-DM never wire:message, renudge drains backlog only, acks flow, commands 403.
