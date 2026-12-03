const auth = require('../lib/auth')
const { wrap } = require('../lib/http')

module.exports = wrap(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  if (!auth.sameOrigin(req)) return res.status(403).json({ error: 'Blocked' })
  const bad = auth.configProblems()
  if (bad.length) return res.status(500).json({ error: 'Server not configured. Missing: ' + bad.join(', ') })

  const ip = auth.ipOf(req)
  if (await auth.locked(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' })

  const { username, password, code } = req.body || {}
  // evaluate every factor so timing doesn't reveal which one failed
  const okUser = auth.safeEq(username || '', auth.env('ADMIN_USERNAME'))
  const okPass = auth.verifyPassword(password || '')
  const step = await auth.checkTotp(String(code || '').replace(/\s/g, ''))
  const okCode = step > 0
  if (!(okUser && okPass && okCode)) {
    await auth.noteFail(ip)
    return res.status(401).json({ error: 'Invalid username, password or code' })
  }
  await auth.useTotp(step) // only burn the code on a full success
  await auth.clearFails(ip)
  res.setHeader('Set-Cookie', auth.cookie(req, auth.makeSession(auth.env('ADMIN_USERNAME')), 12 * 3600))
  res.json({ ok: true })
})
