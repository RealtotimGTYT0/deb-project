# Bot Panel (Vercel)

Web dashboard for the bot worker. Login = admin username + password + authenticator code
(Microsoft Authenticator, Google Authenticator, Authy... on Android/iOS/Windows).
Vercel can't keep Minecraft connections open, so the bots keep running on your phone/PC
(mc-bot) and fetch their settings from this panel every 30 s.

## Deploy
1. `npm install` then `node setup.js` -> pick admin username/password, scan the QR with your
   authenticator app, copy the printed variables.
2. Push this folder to a GitHub repo and import it in Vercel (or run `npx vercel`).
3. Vercel > Project > Settings > Environment Variables: paste all printed variables.
4. Vercel > Storage > Create > Upstash Redis (Marketplace), connect it to the project.
5. Redeploy. Open the site and log in.
6. In mc-bot/config.json set `"panelUrl": "https://YOUR-SITE.vercel.app"` and `"panelToken"` = WORKER_TOKEN.

## Running the bots on Vercel itself
Vercel functions can't stay connected, so this is a **run-once** mode, not 24/7:
a run joins, registers/logs in, runs your commands, then leaves after "Run length" (max 55 s).
- **Run now** button in the panel (needs login).
- **Daily schedule**: `vercel.json` has a Cron at 03:00 UTC. Add env var `CRON_SECRET` (any 20+ random chars)
  and tick "Allow scheduled / external runs". Hobby plans only allow one cron per day.
- **More often**: point a free pinger (e.g. cron-job.org) at `https://YOUR-SITE.vercel.app/api/run`
  with header `Authorization: Bearer <WORKER_TOKEN>` (GET). Each run is a fresh join/leave.
- Runs never overlap (a lock returns 409). Bots joined at the same time need
  join-delay x bot-count to fit inside the run length.
- Set "Version" in the panel (e.g. 1.20.1) for cloud runs: install trims the Minecraft data to fit
  Vercel's 250 MB limit (`prune.js`, Bedrock data only; all Java versions stay).
- For a bot that must stay online all the time, keep using the mc-bot worker on your phone/PC.

## Notes
- Bot passwords are encrypted (AES-256-GCM, key = DATA_KEY) and never sent back to the browser.
- 5 failed logins per IP (25 total) lock logins for 15 minutes. Each authenticator code works once.
- Local test: `node dev.js` (set the same env vars; data goes to .devdata.json).
