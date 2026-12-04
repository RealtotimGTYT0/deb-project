const auth = require('../lib/auth')
const data = require('../lib/data')
const store = require('../lib/store')
const { wrap } = require('../lib/http')

module.exports = wrap(async (req, res) => {
  if (auth.configProblems().length || !auth.readSession(req)) return res.status(401).json({ error: 'Not logged in' })

  if (req.method === 'GET') {
    const d = await data.load()
    let status = {}
    try { status = JSON.parse(await store.get('panel:status') || '{}') } catch {}
    let lastrun = null
    try { lastrun = JSON.parse(await store.get('panel:lastrun') || 'null') } catch {}
    return res.json({ ...data.view(d), status: { at: status.at || 0, bots: status.bots || {} }, lastrun, now: Date.now() })
  }
  if (req.method === 'PUT') {
    if (!auth.sameOrigin(req)) return res.status(403).json({ error: 'Blocked' })
    const next = data.merge(await data.load(), req.body)
    await data.save(next)
    return res.json({ ok: true, ...data.view(next) })
  }
  res.status(405).json({ error: 'Method not allowed' })
})
