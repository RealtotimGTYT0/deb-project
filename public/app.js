const $ = id => document.getElementById(id)
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'panel' }
let state = { commands: [], bots: [] }

async function api (method, url, body) {
  const r = await fetch(url, { method, headers: H, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error || 'Error ' + r.status), { status: r.status })
  return j
}
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v) }
  e.append(...kids)
  return e
}
const field = (cls, label, input) => { const l = el('label', { class: cls }, label, input); return l }
const inp = (val, attrs = {}) => { const i = el('input', attrs); i.value = val ?? ''; return i }
const msg = (id, text, kind) => { const m = $(id); m.textContent = text; m.className = 'msg ' + (kind || '') }

function renderCmds () {
  const box = $('cmds'); box.replaceChildren()
  state.commands.forEach((c, i) => {
    const cmd = inp(c.command, { placeholder: '/command', autocapitalize: 'none', spellcheck: 'false' })
    const after = inp(c.after, { inputmode: 'numeric' }); const every = inp(c.every, { inputmode: 'numeric' })
    cmd.oninput = () => { c.command = cmd.value }; after.oninput = () => { c.after = after.value }; every.oninput = () => { c.every = every.value }
    const x = el('button', { class: 'x', type: 'button', 'aria-label': 'Remove command', text: '✕' })
    x.onclick = () => { state.commands.splice(i, 1); renderCmds() }
    box.append(el('div', { class: 'row cmd' }, field('', 'Command', cmd), field('', 'After (s)', after), field('', 'Every (s)', every), x))
  })
}

function renderBots () {
  const box = $('bots'); box.replaceChildren()
  state.bots.forEach((b, i) => {
    const en = el('input', { type: 'checkbox', 'aria-label': 'Enabled' }); en.checked = b.enabled !== false; en.onchange = () => { b.enabled = en.checked }
    const un = inp(b.username, { autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', maxlength: 16 }); un.oninput = () => { b.username = un.value.trim() }
    const pw = inp('', { type: 'password', autocomplete: 'new-password', placeholder: b.hasPassword ? 'saved (type to change)' : 'password' }); pw.oninput = () => { b.password = pw.value }
    const host = inp(b.host, { placeholder: 'default', autocapitalize: 'none', spellcheck: 'false' }); host.oninput = () => { b.host = host.value }
    const port = inp(b.port, { inputmode: 'numeric', placeholder: 'default' }); port.oninput = () => { b.port = port.value }
    const x = el('button', { class: 'x', type: 'button', 'aria-label': 'Remove bot', text: '✕' })
    x.onclick = () => { state.bots.splice(i, 1); renderBots() }
    const row = el('div', { class: 'row bot' },
      field('en', 'On', en), field('un', 'Username', un), field('pw', 'Password', pw), field('host', 'Own host / IP', host), field('port', 'Port', port), x)
    row.append(el('div', { class: 'state', 'data-user': b.username }))
    box.append(row)
  })
}

function fill (d) {
  const s = d.settings
  $('host').value = s.host; $('port').value = s.port; $('version').value = s.version
  $('reconnect').value = s.reconnectSeconds; $('joinDelay').value = s.joinDelaySeconds
  $('amount').value = d.amount || 0
  $('cloudOn').checked = !!s.cloudEnabled; $('cloudSec').value = s.cloudSeconds || 45
  if (d.lastrun) showRun(d.lastrun)
  state.commands = s.commands.map(c => ({ ...c }))
  state.bots = d.bots.map(b => ({ ...b }))
  renderCmds(); renderBots()
  showStatus(d)
}

function showRun (r) {
  const when = new Date(r.at).toLocaleString()
  $('runMsg').textContent = `Last cloud run: ${when} (${r.seconds}s, ${r.by})`
  $('runMsg').className = 'msg'
  $('runOut').textContent = r.bots.map(b => `${b.username}: ${b.state}${b.error ? ' · ' + b.error : ''}${b.ran.length ? '\n   ran: ' + b.ran.join(', ') : ''}${b.log.length ? '\n   last msg: ' + b.log[b.log.length - 1] : ''}`).join('\n') || 'no bots ran'
}

// Updates only the worker chip and the status lines, never the form fields
function showStatus (d) {
  const st = d.status || { at: 0, bots: {} }
  const on = st.at && d.now - st.at < 90000
  $('worker').textContent = on ? 'worker: online' : 'worker: offline'
  $('worker').className = 'chip' + (on ? ' on' : '')
  document.querySelectorAll('.state').forEach(n => {
    const s = on && st.bots[n.dataset.user]
    n.replaceChildren(...(s ? [el('span', { class: 'dot ' + s.state }), document.createTextNode(`${s.state}${s.detail ? ' · ' + s.detail : ''}`)] : []))
  })
}

function show (which) { $('login').hidden = which !== 'login'; $('panel').hidden = which !== 'panel' }

async function load () {
  try { fill(await api('GET', '/api/data')); show('panel') } catch (e) { if (e.status === 401) show('login'); else { show('login'); msg('loginMsg', e.message, 'bad') } }
}

$('loginForm').onsubmit = async ev => {
  ev.preventDefault(); msg('loginMsg', 'Checking…')
  try {
    await api('POST', '/api/login', { username: $('u').value, password: $('p').value, code: $('c').value })
    $('p').value = ''; $('c').value = ''; msg('loginMsg', ''); await load()
  } catch (e) { msg('loginMsg', e.message, 'bad'); $('c').value = '' }
}
$('logout').onclick = async () => { try { await api('POST', '/api/logout', {}) } catch {} show('login') }
$('addCmd').onclick = () => { state.commands.push({ command: '', after: 0, every: 0 }); renderCmds() }
$('addBot').onclick = () => { state.bots.push({ username: '', host: '', port: '', enabled: true }); renderBots() }
$('save').onclick = async () => {
  msg('saveMsg', 'Saving…')
  try {
    const r = await api('PUT', '/api/data', {
      settings: { host: $('host').value, port: $('port').value, version: $('version').value, reconnectSeconds: $('reconnect').value, joinDelaySeconds: $('joinDelay').value, authWaitSeconds: 10, cloudEnabled: $('cloudOn').checked, cloudSeconds: $('cloudSec').value, commands: state.commands },
      amount: $('amount').value,
      bots: state.bots
    })
    fill(r); msg('saveMsg', 'Saved. The worker picks it up within ~30 s.', 'good')
    showStatus(await api('GET', '/api/data'))
  } catch (e) { if (e.status === 401) show('login'); else msg('saveMsg', e.message, 'bad') }
}
$('runNow').onclick = async () => {
  $('runNow').disabled = true; msg('runMsg', 'Running… this takes up to a minute. Save first if you changed anything.'); $('runOut').textContent = ''
  try { showRun(await api('POST', '/api/run', {})) } catch (e) { if (e.status === 401) show('login'); else msg('runMsg', e.message, 'bad') }
  $('runNow').disabled = false
}
setInterval(async () => {
  if ($('panel').hidden || document.visibilityState !== 'visible') return
  try { showStatus(await api('GET', '/api/data')) } catch (e) { if (e.status === 401) show('login') }
}, 15000)
load()
