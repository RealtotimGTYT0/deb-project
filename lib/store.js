// Upstash Redis (REST) on Vercel; local JSON file for `node dev.js`
const fs = require('fs')
const path = require('path')

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
const FILE = path.join(process.cwd(), '.devdata.json')

async function redis (...args) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(args) })
  const j = await r.json()
  if (j.error) throw new Error('store: ' + j.error)
  return j.result
}

let local = null
const loadLocal = () => {
  if (!local) { try { local = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { local = { v: {}, x: {} } } }
  const now = Date.now()
  for (const k of Object.keys(local.x)) if (local.x[k] < now) { delete local.v[k]; delete local.x[k] }
  return local
}
const saveLocal = () => { try { fs.writeFileSync(FILE, JSON.stringify(local)) } catch {} }

function needStore () {
  if (!URL_ && process.env.VERCEL) throw new Error('No Redis storage connected. In Vercel: Storage > Create > Upstash Redis, connect it to this project, redeploy.')
}

module.exports = {
  async get (k) { needStore(); if (URL_) return redis('GET', k); return loadLocal().v[k] ?? null },
  async set (k, v) { needStore(); if (URL_) return redis('SET', k, v); loadLocal().v[k] = String(v); saveLocal() },
  async incr (k) {
    needStore(); if (URL_) return redis('INCR', k)
    const l = loadLocal(); l.v[k] = String((Number(l.v[k]) || 0) + 1); saveLocal(); return Number(l.v[k])
  },
  async expire (k, s) { needStore(); if (URL_) return redis('EXPIRE', k, s); loadLocal().x[k] = Date.now() + s * 1000; saveLocal() },
  async lock (k, s) {
    needStore()
    if (URL_) return (await redis('SET', k, '1', 'NX', 'EX', s)) === 'OK'
    const l = loadLocal(); if (l.v[k]) return false
    l.v[k] = '1'; l.x[k] = Date.now() + s * 1000; saveLocal(); return true
  },
  async del (k) { needStore(); if (URL_) return redis('DEL', k); const l = loadLocal(); delete l.v[k]; delete l.x[k]; saveLocal() }
}
