const auth = require('../lib/auth')
const data = require('../lib/data')
const store = require('../lib/store')
const { runAll } = require('../lib/runner')
const { wrap } = require('../lib/http')

// Runs the bots once from Vercel (joins, logs in, runs commands, leaves after cloudSeconds).
// Triggers: the "Run now" button (logged in), Vercel Cron (CRON_SECRET) or any pinger with WORKER_TOKEN.
module.exports = wrap(async (req, res) => {
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1] || ''
  const cron = auth.env('CRON_SECRET')
  const byToken = !!bearer && (auth.workerOk(req) || (cron.length >= 16 && auth.safeEq(bearer, cron)))
  const bySession = !byToken && req.method === 'POST' && !!auth.readSession(req) && auth.sameOrigin(req)
  if (!byToken && !bySession) return res.status(401).json({ error: 'Not allowed' })
  if (!byToken && req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  const d = await data.load()
  if (byToken && !d.settings.cloudEnabled) return res.json({ ok: true, skipped: 'scheduled cloud runs are switched off in the panel' })

  const w = data.forWorker(d)
  if (!w.accounts.length) return res.json({ ok: true, skipped: 'no enabled bots' })

  const seconds = d.settings.cloudSeconds || 45
  if (!await store.lock('panel:runlock', seconds + 15)) return res.status(409).json({ error: 'A cloud run is already in progress' })
  try {
    const started = Date.now()
    const bots = await runAll(w.accounts, w.settings, seconds)
    const report = { at: started, seconds: Math.round((Date.now() - started) / 1000), bots, by: byToken ? 'schedule' : 'button' }
    await store.set('panel:lastrun', JSON.stringify(report))
    return res.json({ ok: true, ...report })
  } finally {
    await store.del('panel:runlock')
  }
})
