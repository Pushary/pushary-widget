import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const {
  PUSHARY_API_KEY: apiKey,
  PUSHARY_BASE_URL: baseUrl = 'https://pushary.com',
  CUSTOMER_ID: customerId = 'demo-customer',
  PORT: port = '4100',
} = process.env

if (!apiKey) throw new Error('Set PUSHARY_API_KEY to your full-access Pushary key')

const createSession = () =>
  fetch(`${baseUrl}/api/v1/server/widget-sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ externalId: customerId }),
  })

const firstSession = await createSession()
const { siteId, message } = await firstSession.json()
if (!firstSession.ok) throw new Error(message)

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Northwind account</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 1.5rem; margin: 0 0 16px; }
</style>
</head>
<body>
<main>
  <h1>Your account</h1>
  <div id="approvals"></div>
</main>
<script src="/widget.js"></script>
<script>
  const query = new URLSearchParams(location.search)
  PusharyWidget.mountApprovals(document.getElementById('approvals'), {
    siteId: ${JSON.stringify(siteId)},
    baseUrl: ${JSON.stringify(baseUrl)},
    theme: query.get('theme') ?? 'auto',
    locale: query.get('locale') ?? undefined,
    accent: query.get('accent') ?? undefined,
    getSession: () => fetch('/session', { method: 'POST' }).then(response => {
      if (!response.ok) throw new Error('No widget session')
      return response.json()
    }),
  })
</script>
</body>
</html>`

const answer = async (request, response) => {
  if (request.url === '/session' && request.method === 'POST') {
    const session = await createSession()
    response.writeHead(session.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    response.end(await session.text())
    return
  }
  if (request.url === '/widget.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' })
    response.end(await readFile(new URL('../dist/index.global.js', import.meta.url)))
    return
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  response.end(page)
}

createServer((request, response) => {
  answer(request, response).catch(error => {
    console.error(error)
    response.writeHead(502).end()
  })
}).listen(Number(port), '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}`))
