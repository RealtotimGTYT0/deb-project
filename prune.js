// Vercel limit is 250 MB per function; minecraft-data ships ~400 MB of Bedrock data we don't use.
const fs = require('fs')
const path = require('path')
const dir = path.join(__dirname, 'node_modules', 'minecraft-data', 'minecraft-data', 'data', 'bedrock')
if (fs.existsSync(dir)) {
  for (const d of fs.readdirSync(dir)) if (d !== 'common') fs.rmSync(path.join(dir, d), { recursive: true, force: true })
  console.log('Pruned Bedrock data')
}
