// One cloud session: join, register/login, run commands, leave when time is up.
const mineflayer = require('mineflayer')

const WRONG = /wrong password|incorrect password|invalid password/i
const SUCCESS = /success(fully)? (logged|registered|login|registration)|(logged in|registered|login|registration) success|you are now logged in|already logged in/i
const sleep = ms => new Promise(r => setTimeout(r, ms))

function target (account, s) {
  let host = account.host || s.host || 'localhost'
  let port = account.host ? Number(account.port) : Number(account.port || s.port)
  const m = String(host).trim().match(/^(.+):(\d{1,5})$/)
  if (m && !String(host).includes('::')) { host = m[1]; port = port || Number(m[2]) }
  return { host: String(host).trim(), port: port || 25565 }
}

async function runOne (account, s, deadline, startDelayMs) {
  const rep = { username: account.username, state: 'skipped', ran: [], log: [], error: '' }
  const note = t => { rep.log.push(String(t).slice(0, 150)); if (rep.log.length > 10) rep.log.shift() }
  await sleep(startDelayMs)
  const t = target(account, s)

  while (Date.now() < deadline - 3000) {
    rep.state = 'connecting'
    let failed = false
    const left = await new Promise(resolve => {
      const bot = mineflayer.createBot({ host: t.host, port: t.port, username: account.username, version: s.version || false, auth: 'offline', physicsEnabled: false, logErrors: false, hideErrors: true })
      const timers = []
      let authed = false
      let quiet = null
      let lastSent = 0
      let finished = false
      const finish = why => {
        if (finished) return
        finished = true
        timers.forEach(x => { clearTimeout(x); clearInterval(x) })
        clearTimeout(quiet)
        try { bot.end('done') } catch {}
        resolve(why)
      }
      timers.push(setTimeout(() => finish('time'), Math.max(0, deadline - Date.now())))
      timers.push(setTimeout(() => { if (!bot.entity) { rep.error = 'join timed out'; finish('retry') } }, 25000))

      const ready = () => {
        if (authed || failed) return
        authed = true
        clearTimeout(quiet)
        rep.state = 'ready'
        for (const c of s.commands || []) {
          const at = (c.after || 0) * 1000
          if (Date.now() + at > deadline - 1000) { note(`skipped ${c.command} (delay longer than the run)`); continue }
          timers.push(setTimeout(() => {
            const go = () => { bot.chat(c.command); rep.ran.push(c.command) }
            go()
            if (c.every > 0) timers.push(setInterval(go, c.every * 1000))
          }, at))
        }
      }
      const waitQuiet = () => { clearTimeout(quiet); quiet = setTimeout(ready, (s.authWaitSeconds || 10) * 1000) }
      const onText = text => {
        if (authed || failed || !text) return
        if (WRONG.test(text)) { failed = true; rep.state = 'wrongpass'; rep.error = 'wrong password'; return finish('wrongpass') }
        if (SUCCESS.test(text)) return ready()
        let action = null
        if (/already registered/i.test(text)) action = 'login'
        else if (/\/register\b|\/reg\b|not registered/i.test(text)) action = 'register'
        else if (/\/login\b|\/l </i.test(text)) action = 'login'
        if (!action) return
        waitQuiet()
        if (Date.now() - lastSent < 3000) return
        lastSent = Date.now()
        const p = account.password
        bot.chat(action === 'register' ? `/register ${p} ${p}` : `/login ${p}`)
      }
      bot.on('messagestr', (m, pos) => { note(m); if (pos !== 'chat') onText(m) })
      bot.on('actionBar', m => onText(m.toString()))
      bot.on('title', x => onText(typeof x === 'string' ? x : JSON.stringify(x)))
      bot.once('spawn', () => { rep.state = 'joined'; waitQuiet() })
      bot.on('kicked', r => { rep.error = 'kicked: ' + (typeof r === 'string' ? r : JSON.stringify(r)).slice(0, 100) })
      bot.on('error', e => { rep.error = e.message.slice(0, 100) })
      bot.once('end', () => finish('retry'))
    })
    if (left === 'time' || left === 'wrongpass') break
    rep.state = 'disconnected'
    await sleep(Math.min((s.reconnectSeconds || 15) * 1000, Math.max(0, deadline - Date.now() - 4000)))
  }
  if (rep.state === 'ready' || rep.state === 'joined') rep.state = rep.state === 'ready' ? 'done' : 'joined (no login prompt seen)'
  return rep
}

async function runAll (accounts, s, seconds) {
  const deadline = Date.now() + seconds * 1000
  const gap = (s.joinDelaySeconds ?? 5) * 1000
  return Promise.all(accounts.map((a, i) => runOne(a, s, deadline, i * gap)))
}

module.exports = { runAll }
