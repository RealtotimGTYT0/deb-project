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

## Notes
- Bot passwords are encrypted (AES-256-GCM, key = DATA_KEY) and never sent back to the browser.
- 5 failed logins per IP (25 total) lock logins for 15 minutes. Each authenticator code works once.
- Local test: `node dev.js` (set the same env vars; data goes to .devdata.json).
