const crypto = require('crypto')
const store = require('./store')

class Invalid extends Error {}
const KEY = 'panel:data'

const defaults = () => ({
  settings: { host: 'localhost', port: 25565, version: '', auth: 'offline', reconnectSeconds: 15, joinDelaySeconds: 5, authWaitSeconds: 10, cloudEnabled: false, cloudSeconds: 45, commands: [] },
  bots: [],
  amount: 0,
  updated: 0
})

function aesKey () {
  const secret = process.env.DATA_KEY || process.env.SESSION_SECRET || ''
  if (secret.length < 32) throw new Error('DATA_KEY missing')
  return crypto.scryptSync(secret, 'mc-panel-v1', 32)
}
function encrypt (text) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', aesKey(), iv)
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')
}
function decrypt (b64) {
  const b = Buffer.from(b64, 'base64')
  const d = crypto.createDecipheriv('aes-256-gcm', aesKey(), b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}

async function load () {
  const raw = await store.get(KEY)
  if (!raw) return defaults()
  const d = JSON.parse(raw)
  return { ...defaults(), ...d, settings: { ...defaults().settings, ...d.settings } }
}
const save = d => store.set(KEY, JSON.stringify(d))

function int (v, min, max, name, def) {
  if (v === '' || v === null || v === undefined) return def
  const n = Number(v)
  if (!Number.isFinite(n) || n < min || n > max) throw new Invalid(`${name} must be ${min}-${max}`)
  return Math.round(n)
}
function hostStr (v, name, allowEmpty) {
  v = String(v ?? '').trim()
  if (!v && allowEmpty) return ''
  if (!/^[A-Za-z0-9._:\-\[\]]{1,253}$/.test(v)) throw new Invalid(`${name} is not a valid address`)
  return v
}

function merge (cur, input) {
  if (!input || typeof input !== 'object') throw new Invalid('Bad request')
  const s = input.settings || {}
  const settings = {
    host: hostStr(s.host || 'localhost', 'Default host'),
    port: int(s.port, 1, 65535, 'Default port', 25565),
    version: String(s.version || '').trim().slice(0, 20),
    auth: 'offline',
    reconnectSeconds: int(s.reconnectSeconds, 1, 3600, 'Reconnect seconds', 15),
    joinDelaySeconds: int(s.joinDelaySeconds, 0, 300, 'Join delay', 5),
    authWaitSeconds: int(s.authWaitSeconds, 1, 120, 'Auth wait', 10),
    cloudEnabled: s.cloudEnabled === true,
    cloudSeconds: int(s.cloudSeconds, 10, 55, 'Cloud run length', 45),
    commands: []
  }
  if (!/^[0-9A-Za-z.\-]*$/.test(settings.version)) throw new Invalid('Version is not valid')
  const cmds = Array.isArray(s.commands) ? s.commands : []
  if (cmds.length > 50) throw new Invalid('Max 50 commands')
  for (const c of cmds) {
    const command = String(c.command || '').trim().slice(0, 256)
    if (!command) continue
    settings.commands.push({ command, after: int(c.after, 0, 86400, 'Command delay', 0), every: int(c.every, 0, 86400, 'Command repeat', 0) })
  }

  const list = Array.isArray(input.bots) ? input.bots : []
  if (list.length > 100) throw new Invalid('Max 100 bots')
  const old = new Map(cur.bots.map(b => [b.username, b]))
  const seen = new Set()
  const bots = list.map(b => {
    const username = String(b.username || '').trim()
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) throw new Invalid(`Bad username "${username}" (3-16 letters, digits, _)`)
    if (seen.has(username.toLowerCase())) throw new Invalid(`Duplicate bot ${username}`)
    seen.add(username.toLowerCase())
    let passwordEnc = old.get(username)?.passwordEnc
    if (b.password) {
      if (String(b.password).length > 128) throw new Invalid('Password too long')
      passwordEnc = encrypt(String(b.password))
    }
    if (!passwordEnc) throw new Invalid(`Password needed for ${username}`)
    return {
      username, passwordEnc,
      host: hostStr(b.host, `Host of ${username}`, true),
      port: b.port === '' || b.port == null ? 0 : int(b.port, 1, 65535, `Port of ${username}`, 0),
      enabled: b.enabled !== false
    }
  })
  return { settings, bots, amount: int(input.amount, 0, 100, 'Amount', 0), updated: Date.now() }
}

const view = d => ({
  settings: d.settings,
  amount: d.amount,
  updated: d.updated,
  bots: d.bots.map(b => ({ username: b.username, host: b.host, port: b.port || '', enabled: b.enabled, hasPassword: true }))
})

// What the worker receives: enabled bots (first `amount`), passwords decrypted
function forWorker (d) {
  let list = d.bots.filter(b => b.enabled)
  if (d.amount > 0) list = list.slice(0, d.amount)
  return {
    settings: d.settings,
    accounts: list.map(b => ({ username: b.username, password: decrypt(b.passwordEnc), host: b.host || '', port: b.port || 0 })),
    rev: d.updated
  }
}

module.exports = { Invalid, load, save, merge, view, forWorker, encrypt, decrypt }
