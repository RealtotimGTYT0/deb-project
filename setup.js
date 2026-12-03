// Generates the environment variables for Vercel. Run: node setup.js
const crypto = require('crypto')
const readline = require('readline')

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function b32 (buf) {
  let bits = ''
  for (const b of buf) bits += b.toString(2).padStart(8, '0')
  let out = ''
  for (let i = 0; i + 5 <= bits.length; i += 5) out += A[parseInt(bits.slice(i, i + 5), 2)]
  return out
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY })
let hide = false
const orig = rl._writeToOutput
rl._writeToOutput = function (t) { if (!hide) orig.call(this, t) }
const lines = []
let waiting = null
rl.on('line', l => { if (waiting) { const w = waiting; waiting = null; w(l) } else lines.push(l) })
function ask (q, hidden) {
  process.stdout.write(q)
  hide = !!hidden
  return new Promise(resolve => {
    const done = l => { hide = false; if (hidden) process.stdout.write('\n'); resolve(l) }
    if (lines.length) done(lines.shift()); else waiting = done
  })
}

;(async () => {
  const user = (await ask('Admin username: ')).trim()
  const pass = await ask('Admin password (min 10 chars, hidden): ', true)
  if (!user || pass.length < 10) { console.log('Username required and password needs 10+ characters.'); process.exit(1) }

  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(pass, salt, 32)
  const secret = b32(crypto.randomBytes(20))
  const url = `otpauth://totp/Bot%20Panel:${encodeURIComponent(user)}?secret=${secret}&issuer=Bot%20Panel`

  console.log('\nAdd these in Vercel > Project > Settings > Environment Variables:\n')
  console.log('ADMIN_USERNAME=' + user)
  console.log('ADMIN_PASSWORD_HASH=' + ['scrypt', salt.toString('base64url'), hash.toString('base64url')].join('$'))
  console.log('TOTP_SECRET=' + secret)
  console.log('SESSION_SECRET=' + crypto.randomBytes(32).toString('base64url'))
  console.log('DATA_KEY=' + crypto.randomBytes(32).toString('base64url'))
  console.log('WORKER_TOKEN=' + crypto.randomBytes(32).toString('base64url') + '   <- also put this in the bot config.json as panelToken')

  console.log('\nAuthenticator: scan this QR with Microsoft Authenticator, Google Authenticator, Authy, etc.')
  console.log('(or choose "enter key manually" and type: ' + secret + ')\n')
  try { console.log(await require('qrcode').toString(url, { type: 'terminal', small: true })) } catch { console.log(url) }
  console.log('Keep DATA_KEY safe: it encrypts the saved bot passwords. Changing it makes them unreadable.')
  rl.close()
})()
