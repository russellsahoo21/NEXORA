import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { id, read, create, mutate, fail, get, all, run, remote, audit, find, events, password, digest } from './db.mjs'
import { models, generate, custom, endpoint } from './models.mjs'
import { providerUrl, resolveProvider } from './provider-url.mjs'
import { putFile, bytes, catalog, enabled } from './tools.mjs'
import { retrieve, semantic } from './context.mjs'
import { action } from './actions.mjs'
import { credentials, provider, providerDraft } from '../shared/schema.mjs'
import { startWorker, wake, personalChat } from './worker.mjs'

const port = Number(process.env.PORT || 4317), origin = process.env.ORIGIN || 'http://127.0.0.1:' + port
const secure = origin.startsWith('https:'), cookie = secure ? '__Host-nexora' : 'nexora'
const ttl = 7 * 86400000
const limits = new Map()
function limit(key, max) {
  const now = Date.now()
  let v = limits.get(key)
  if (!v || v.until < now) { v = { until: now + 60000, n: 0 }; limits.set(key, v) }
  if (++v.n > max) fail('Too many requests. Try again in a minute.', 429)
}
async function collect(req, max) {
  let n = 0; const chunks = []
  for await (const b of req) { n += b.length; if (n > max) fail('File or request too large', 413); chunks.push(b) }
  return Buffer.concat(chunks)
}
const userFor = token => get('SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON s."user"=u.id WHERE s.hash=? AND s.expires>?', token, Date.now())
const roleFor = async (cid, uid) => (await get('SELECT role FROM members WHERE company=? AND "user"=?', cid, uid))?.role
const companyList = uid => all('SELECT c.id,' + (remote ? "c.state::jsonb->>'name'" : "json_extract(c.state,'$.name')") + ' name,m.role FROM companies c JOIN members m ON c.id=m.company WHERE m."user"=?', uid)
function stream(req, res, token, cid) {
  limit('streams' + token, 30)
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
  const write = async (type, data) => {
    try {
    const user = await userFor(token)
    if (res.destroyed || !user || !await roleFor(cid, user.id) || res.writableLength > 200000) return res.end()
    res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
    } catch { res.end() }
  }
  events.on(cid, write); write('sync', {})
  const timer = setInterval(() => write('ping', {}), 20000)
  res.on('close', () => { clearInterval(timer); events.off(cid, write) })
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
}
async function handle(req, res) {
  const url = new URL(req.url, origin), route = url.pathname, q = Object.fromEntries(url.searchParams)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()')
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-src 'self' blob:; media-src 'self' blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
  const json = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value ?? {})) }
  if (route === '/health') return json({ ok: true })
  const allowedHosts = [new URL(origin).host, process.env.RENDER_EXTERNAL_HOSTNAME].filter(Boolean)
  if (!allowedHosts.includes(req.headers.host) || req.headers.origin && req.headers.origin !== origin) fail('Use ' + origin, 403)
  if (!route.startsWith('/api/')) {
    const name = route === '/' ? 'index.html' : route.slice(1), type = mime[extname(name)]
    if (!/^[a-zA-Z0-9_.-]+$/.test(name) || !type || !existsSync('dist/' + name)) fail('Not found', 404)
    res.setHeader('Content-Type', type)
    if (type.startsWith('font') || type === 'image/webp') res.setHeader('Cache-Control', 'private, max-age=86400')
    return res.end(readFileSync('dist/' + name))
  }
  const post = req.method === 'POST'
  if (post ? (req.headers.origin !== origin || req.headers['x-nexora'] !== '1') : req.method !== 'GET') fail('Invalid request origin or method', 403)
  const ip = req.socket.remoteAddress
  const token = digest((req.headers.cookie || '').split(/;\s*/).find(s => s.startsWith(cookie + '='))?.slice(cookie.length + 1) || '')
  const user = await userFor(token)
  const setCookie = v => res.setHeader('Set-Cookie', cookie + '=' + v + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + (v ? ttl / 1000 : 0) + (secure ? '; Secure' : ''))
  limit(user ? user.id : ip, user ? 600 : 150)
  let input
  if (post && route !== '/api/upload') {
    try { input = JSON.parse(await collect(req, 1200000)) } catch (e) { if (e.status) throw e; fail('Invalid JSON') }
  }
  if (route === '/api/session' && !post) return json({ user: user || null, companies: user ? await companyList(user.id) : [], invite: Boolean(process.env.SIGNUP_CODE) })
  if (post && ['/api/signup', '/api/login'].includes(route)) {
    limit('auth' + ip, 15)
    const { name, email, password: pw, invite } = credentials.parse(input)
    let account = await get('SELECT * FROM users WHERE email=?', email)
    if (route === '/api/signup') {
      if (!name || account) fail('Name required or email already registered')
      if (process.env.SIGNUP_CODE && invite !== process.env.SIGNUP_CODE) fail('Invalid invitation code', 403)
      account = { id: id() }
      const hash = await password(pw)
      if (!(await run('INSERT INTO users VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING', account.id, email, name, hash)).changes) fail('Email already registered')
    } else if (!account || !await password(pw, account.hash)) fail('Incorrect email or password', 401)
    const key = randomBytes(32).toString('hex')
    await run('DELETE FROM sessions WHERE hash=?', token)
    await run('INSERT INTO sessions(hash,"user",expires) VALUES(?,?,?)', digest(key), account.id, Date.now() + ttl)
    setCookie(key); return json({ ok: true })
  }
  if (!user) fail('Please sign in again', 401)
  if (route === '/api/logout' && post) { await run('DELETE FROM sessions WHERE hash=?', token); setCookie(''); return json({ ok: true }) }
  if (route === '/api/companies' && post) return json({ id: await create(user, z.string().trim().min(1).max(120).parse(input.name)) })
  const cid = z.uuid().parse(q.company)
  const access = async () => await roleFor(cid, user.id) ?? fail('No access to this company', 403)
  const role = await access()
  if (route === '/api/events' && !post) return stream(req, res, token, cid)
  if (route === '/api/state' && !post) {
    const c = await read(cid)
    c.recordings = c.recordings.filter(f => f.expires > Date.now())
    c.jobs = c.jobs.map(({ output, ...j }) => j)
    return json({
      ...c, role, audit: await all('SELECT * FROM audit WHERE company=? ORDER BY seq DESC LIMIT 300', cid),
      members: await all('SELECT u.name,u.email,m.role FROM members m JOIN users u ON u.id=m."user" WHERE company=?', cid),
      config: { endpoints: Object.keys(custom), catalog: catalog(), terminal: enabled, semantic }
    })
  }
  if (route === '/api/preview' && !post) {
    const f = find((await read(cid)).files, q.id)
    if (!f.artifact || !f.checks) fail('Only generated website versions can be previewed')
    const script = q.scripts === 'yes'
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Security-Policy', "sandbox " + (script ? "allow-scripts" : "") + "; default-src 'none'; base-uri 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src " + (script ? "'unsafe-inline'" : "'none'") + "; form-action 'none'; frame-ancestors 'self'")
    return res.end(await bytes(cid, q.id))
  }
  if (route === '/api/file' && !post) {
    const c = await read(cid), f = find([...c.files, ...c.recordings], q.id)
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(f.name))
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    res.setHeader('Content-Type', 'application/octet-stream')
    return res.end(await bytes(cid, q.id))
  }
  if (route === '/api/upload' && post) {
    if (role === 'viewer') fail('Read only', 403)
    const recording = q.record === 'yes', days = recording ? z.coerce.number().int().min(1).max(90).parse(q.days) : 0
    const buf = await collect(req, recording ? 32000000 : 5000000)
    if (!buf.length || access() === 'viewer') fail('Upload unavailable')
    const name = z.string().max(180).min(1).parse(q.name).replace(/[^\p{L}\p{N}_. -]/gu, '_')
    return json({
      id: await mutate(cid, async c => {
        const r = find(c.rooms, q.room), expires = days ? Date.now() + 86400000 * days : null
        if (recording && (r.kind !== 'meeting' || q.consent !== 'yes')) fail('Consent required')
        const f = await putFile(c, { name, room: r.id, text: !recording && /\.(md|txt|csv|json|js|html|css)$/i.test(name), expires }, buf, expires)
        c[recording ? 'recordings' : 'files'].push(f)
        await audit(c, user.name, recording ? 'Recording saved with consent' : 'Attachment saved', name)
        return f.id
      })
    })
  }
  if (route === '/api/personal-chat' && post) {
    if (role === 'viewer') fail('Operator access required', 403)
    limit('personal' + user.id, 20)
    const history = z.array(z.object({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(4000)})).min(1).max(12).parse(input.history)
    return json({answer:await personalChat(cid, history)})
  }
  if (route === '/api/search' && post) return json(await retrieve(await read(cid), z.string().max(500).parse(input.query), () => true, AbortSignal.timeout(6000)))
  if ((route === '/api/models' || route === '/api/provider-test') && post) {
    if (role !== 'owner') fail('Owner permission required', 403)
    limit('models' + user.id, 20)
    const saved = input.id === undefined ? null : find((await read(cid)).providers, input.id)
    let connection = saved, key
    if (input.draft !== undefined) {
      if (saved && saved.kind !== 'Custom') fail('Draft checks require a custom provider')
      const draft = providerDraft.parse(input.draft)
      if (draft.baseUrl && draft.endpoint) fail('Choose one custom destination')
      if (draft.baseUrl) draft.baseUrl = providerUrl(draft.baseUrl)
      connection = { ...draft, id: saved?.id, kind: 'Custom' }
      const same = saved && (saved.baseUrl || '') === draft.baseUrl && saved.endpoint === draft.endpoint
      if (saved?.hasKey && !same && !draft.key) fail('Enter an API key for the new destination')
      key = draft.key || (same ? undefined : '')
    }
    if (!connection) fail('Choose a provider')
    endpoint(connection)
    const model = route === '/api/provider-test' ? provider.shape.model.parse(input.model ?? saved?.model) : ''
    try {
      if (!model) return json({ models: await models(cid, connection, key) })
      await generate(cid, connection, { model, maxTokens: 128 }, {
        system: 'This is a connection test.', user: 'Reply with OK.'
      }, AbortSignal.timeout(12000), () => {}, key)
      return json({ connected: true })
    } catch (error) {
      if (error.status) throw error
      fail(['TimeoutError', 'AbortError', 'ABORT_ERR'].includes(error.code || error.name)
        ? 'Provider connection timed out' : 'Invalid provider response', 502)
    }
  }
  if (route === '/api/action' && post) {
    const cmd = z.object({ op: z.string().max(50), id: z.string().max(40).optional(), data: z.any() }).parse(input)
    if (cmd.op === 'provider' && role === 'owner' && cmd.data?.baseUrl) {
      const config = provider.parse(cmd.data)
      if (config.kind !== 'Custom' || config.endpoint) fail('Choose one custom destination')
      try { await resolveProvider(config.baseUrl, AbortSignal.timeout(5000)) }
      catch (error) {
        if (error.name === 'TimeoutError') fail('Provider hostname lookup timed out', 502)
        throw error
      }
    }
    const result = await mutate(cid, async c => action(c, user, await access(), cmd))
    wake(); return json({ id: result })
  }
  fail('Route unavailable', 404)
}
setInterval(async () => {
  try {
  for (const [key, v] of limits) if (Date.now() > v.until) limits.delete(key)
  await run('DELETE FROM sessions WHERE expires<=?', Date.now())
  await run('DELETE FROM blobs WHERE expires<=?', Date.now())
  } catch (error) { console.error('Cleanup failed', error.code || error.name) }
}, 60000).unref()
const server = createServer((req, res) => handle(req, res).catch(e => {
  if (res.headersSent) return res.end()
  const issue = e.issues?.[0]
  if (!e.status && !issue) console.error(e.name, e.code || '', e.stack?.split('\n')[1])
  res.writeHead(e.status || (issue ? 400 : 500), { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: issue ? issue.path.join('.') + ' ' + issue.message : e.status ? e.message : 'Request failed. Check server configuration.' }))
}))
server.requestTimeout = 60000
await startWorker()
server.listen(port, process.env.HOST || '127.0.0.1', () => { console.log('NEXORA ' + origin) })
