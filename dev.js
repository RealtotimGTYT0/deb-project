// Local test server: node dev.js  (uses .devdata.json instead of Redis)
const http = require('http')
const fs = require('fs')
const path = require('path')

const port = process.env.PORT || 3000
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  res.status = c => { res.statusCode = c; return res }
  res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)) }
  if (url.pathname.startsWith('/api/')) {
    const f = path.join(__dirname, url.pathname + '.js')
    if (!fs.existsSync(f)) return res.status(404).json({ error: 'nope' })
    let body = ''
    for await (const c of req) body += c
    req.body = body && (req.headers['content-type'] || '').includes('json') ? body : undefined
    return require(f)(req, res)
  }
  const file = path.join(__dirname, 'public', url.pathname === '/' ? 'index.html' : url.pathname)
  if (!file.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(file)) return res.status(404).end('Not found')
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
  res.end(fs.readFileSync(file))
}).listen(port, () => console.log('Panel on http://localhost:' + port))
