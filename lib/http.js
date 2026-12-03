const { Invalid } = require('./data')

function wrap (fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    try {
      if (typeof req.body === 'string') { try { req.body = JSON.parse(req.body) } catch { req.body = null } }
      await fn(req, res)
    } catch (e) {
      if (e instanceof Invalid) return res.status(400).json({ error: e.message })
      console.error(e)
      res.status(500).json({ error: String(e.message || e).startsWith('No Redis') ? e.message : 'Server error' })
    }
  }
}
module.exports = { wrap }
