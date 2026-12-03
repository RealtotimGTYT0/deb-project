const auth = require('../lib/auth')
const { wrap } = require('../lib/http')

module.exports = wrap(async (req, res) => {
  if (req.method !== 'POST' || !auth.sameOrigin(req)) return res.status(403).json({ error: 'Blocked' })
  res.setHeader('Set-Cookie', auth.cookie(req, '', 0))
  res.json({ ok: true })
})
