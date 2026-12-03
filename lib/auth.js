const crypto = require('crypto')
const store = require('./store')

const env = n => process.env[n] || ''
const sha = s => crypto.createHash('sha256').update(String(s)).digest()
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b))
const SESSION_HOURS = 12

function configProblems () {
  const p = []
  if (!env('ADMIN_USERNAME')) p.push('ADMIN_USERNAME')
  if (!env('ADMIN_PASSWORD_HASH') && !env('ADMIN_PASSWORD')) p.push('ADMIN_PASSWORD_HASH')
  if (!env('TOTP_SECRET')) p.push('TOTP_SECRET')
  if (env('SESSION_SECRET').length < 32) p.push('SESSION_SECRET (32+ chars)')
  if (env('WORKER_TOKEN').length < 24) p.push('WORKER_TOKEN (24+ chars)')
  return p
}

function verifyPassword (pw) {
  const h = env('ADMIN_PASSWORD_HASH')
  if (h) {
    const [t, salt, hash] = h.split('$')
    if (t !== 'scrypt' || !salt || !hash) return false
    const want = Buffer.from(hash, 'base64url')
    const got = crypto.scryptSync(String(pw), Buffer.from(salt, 'base64url'), want.length)
    return crypto.timingSafeEqual(got, want)
  }
  return safeEq(pw, env('ADMIN_PASSWORD'))
}

function b32decode (s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const c of s.replace(/[\s=-]/g, '').toUpperCase()) {
    const i = A.indexOf(c)
    if (i < 0) throw new Error('bad base32')
    bits += i.toString(2).padStart(5, '0')
  }
  const out = []
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(out)
}

function hotp (key, counter, digits = 6) {
  const b = Buffer.alloc(8)
  b.writeBigUInt64BE(BigInt(counter))
  const h = crypto.createHmac('sha1', key).update(b).digest()
  const o = h[19] & 15
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(n % 10 ** digits).padStart(digits, '0')
}

// Returns the matching time step (not yet marked as used) or 0
async function checkTotp (code, now = Date.now()) {
  if (!/^\d{6}$/.test(String(code))) return 0
  const key = b32decode(env('TOTP_SECRET'))
  const step = Math.floor(now / 30000)
  const last = Number(await store.get('panel:lastTotp')) || 0
  for (const d of [0, -1, 1]) {
    const s = step + d
    if (hotp(key, s) === String(code)) {
      return s > last ? s : 0 // an already used code is a replay
    }
  }
  return 0
}
const useTotp = step => store.set('panel:lastTotp', step)

const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim()
async function locked (ip) {
  const [a, g] = await Promise.all([store.get('panel:fail:' + ip), store.get('panel:fail:all')])
  return Number(a) >= 5 || Number(g) >= 25
}
async function noteFail (ip) {
  for (const k of ['panel:fail:' + ip, 'panel:fail:all']) {
    if (await store.incr(k) === 1) await store.expire(k, 900)
  }
}
const clearFails = ip => store.del('panel:fail:' + ip)

const sign = p => crypto.createHmac('sha256', env('SESSION_SECRET')).update(p).digest('base64url')
function makeSession (u) {
  const p = Buffer.from(JSON.stringify({ u, exp: Date.now() + SESSION_HOURS * 3600e3 })).toString('base64url')
  return p + '.' + sign(p)
}
function readSession (req) {
  const c = (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith('sid='))
  if (!c) return null
  const [p, sig] = c.slice(4).split('.')
  if (!p || !sig || !safeEq(sig, sign(p))) return null
  try {
    const d = JSON.parse(Buffer.from(p, 'base64url').toString())
    return d.exp > Date.now() && d.u === env('ADMIN_USERNAME') ? d : null
  } catch { return null }
}
const isHttps = req => req.headers['x-forwarded-proto'] === 'https' || !!process.env.VERCEL
function cookie (req, value, maxAge) {
  return `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`
}

function sameOrigin (req) {
  if (req.headers['x-requested-with'] !== 'panel') return false
  if (req.headers.origin) { try { return new URL(req.headers.origin).host === req.headers.host } catch { return false } }
  return true
}

function workerOk (req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '')
  return !!m && env('WORKER_TOKEN').length >= 24 && safeEq(m[1], env('WORKER_TOKEN'))
}

module.exports = { configProblems, verifyPassword, checkTotp, useTotp, hotp, b32decode, ipOf, locked, noteFail, clearFails, makeSession, readSession, cookie, sameOrigin, workerOk, safeEq, env }
