const auth = require('../lib/auth')
const data = require('../lib/data')
const store = require('../lib/store')
const { wrap } = require('../lib/http')

module.exports = wrap(async (req, res) => {
  if (!auth.workerOk(req)) return res.status(401).json({ error: 'Bad token' })

  if (req.method === 'GET') return res.json(data.forWorker(await data.load()))

  if (req.method === 'POST') {
    const bots = {}
    const src = (req.body && req.body.bots) || {}
    for (const k of Object.keys(src).slice(0, 100)) {
      bots[String(k).slice(0, 16)] = { state: String(src[k].state || '').slice(0, 20), detail: String(src[k].detail || '').slice(0, 120) }
    }
    await store.set('panel:status', JSON.stringify({ at: Date.now(), bots }))
    return res.json({ ok: true })
  }
  res.status(405).json({ error: 'Method not allowed' })
})
