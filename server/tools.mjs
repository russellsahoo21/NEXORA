import { parse } from 'parse5'
import { Script } from 'node:vm'
import { spawn } from 'node:child_process'
import { fail, find, get, run, id } from './db.mjs'
import { checked, bounded } from './models.mjs'

// Parse only. Never run generated scripts in this process.
export function inspect(html) {
  const tree = parse(html), tags = [], stack = [tree], failures = []
  while (stack.length) {
    const x = stack.pop()
    if (x.tagName) tags.push(x)
    stack.push(...(x.childNodes || []))
  }
  const nodes = n => tags.filter(x => x.tagName === n)
  const attr = (x, k) => x.attrs.find(a => a.name === k)?.value
  const check = (name, pass) => { if (!pass) failures.push(name); return { name, pass: Boolean(pass) } }
  const scripts = nodes('script').filter(x => !attr(x, 'type') || attr(x, 'type') === 'text/javascript')
  const tests = [
    check('HTML5 doctype', tree.childNodes.some(x => x.nodeName === '#documentType' && x.name === 'html')),
    check('Document title', nodes('title')[0]?.childNodes[0]?.value?.trim()),
    check('Mobile viewport', nodes('meta').some(x => attr(x, 'name') === 'viewport' && attr(x, 'content')?.includes('width=device-width'))),
    check('Top-level heading', nodes('h1').length > 0),
    check('Image descriptions', nodes('img').every(x => attr(x, 'alt') !== undefined)),
    check('Unique IDs', new Set(tags.map(x => attr(x, 'id')).filter(Boolean)).size === tags.filter(x => attr(x, 'id')).length),
    check('Self-contained scripts', nodes('script').every(x => !attr(x, 'src'))),
    check('Classic JavaScript syntax', scripts.every(x => { try { new Script(x.childNodes[0]?.value || ''); return true } catch { return false } }))
  ]
  return { tests, pass: failures.length === 0 }
}
export async function putFile(c, data, content, expires = null) {
  const f = { ...data, id: id(), time: Date.now(), size: Buffer.byteLength(content) }
  await run('INSERT INTO blobs VALUES(?,?,?,?)', f.id, c.id, Buffer.from(content), expires)
  return f
}
export const bytes = async (cid, fid) => (await get('SELECT content FROM blobs WHERE company=? AND id=? AND (expires IS NULL OR expires>?)', cid, fid, Date.now()))?.content ?? fail('File unavailable', 404)
export const body = async (cid, fid) => Buffer.from(await bytes(cid, fid)).toString()
export const registry = JSON.parse(process.env.TOOLS_JSON || '{}')
export const enabled = process.env.RUNNER === 'docker'
export const catalog = () => Object.entries(registry).map(([name, t]) => ({ name, permission: t.type === 'search' ? 'research' : 'integration', description: t.description }))
export function validateTool(a, r) {
  if (r.tool === 'terminal') {
    if (!enabled || !a.tools.includes('terminal') || typeof r.args.command !== 'string' || !r.args.command.trim() || r.args.command.length > 4000) fail('Terminal denied')
  } else if (!catalog().some(t => t.name === r.tool && a.tools.includes(t.permission))) fail('Tool denied')
}
export async function execute(a, r, signal, html) {
  validateTool(a, r)
  if (r.tool === 'terminal') return sandbox(r.args.command, html, signal)
  const t = registry[r.tool], headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (t.token) headers.Authorization = 'Bearer ' + t.token
  const send = async data => {
    const res = await checked(t.url, { method: 'POST', headers, body: JSON.stringify(data), signal })
    if (res.headers.has('mcp-session-id')) headers['Mcp-Session-Id'] = res.headers.get('mcp-session-id')
    const raw = await bounded(res, 250000)
    if (!raw) return ''
    if (t.type !== 'mcp') return raw
    const msg = JSON.parse(raw.startsWith('{') ? raw : raw.split('\n').find(s => s.startsWith('data:'))?.slice(5))
    if (msg.error || msg.result?.isError) fail('MCP tool returned an error')
    return msg.result
  }
  if (t.type === 'mcp') {
    const init = await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'nexora', version: '0.1' } } })
    headers['MCP-Protocol-Version'] = init.protocolVersion
    await send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    return JSON.stringify(await send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: t.tool, arguments: r.args } })).slice(0, 12000)
  }
  return (await send(r.args)).slice(0, 12000)
}
function sandbox(command, html, signal) {
  return new Promise((resolve, reject) => {
    const name = 'nexora-' + id()
    const child = spawn('docker', ['run', '--name', name, '--rm', '-i', '--network=none', '--cap-drop=ALL', '--security-opt=no-new-privileges', '--read-only', '--pids-limit=32', '--memory=128m', '--cpus=0.5', '--user=65534:65534', '--tmpfs=/tmp:rw,noexec,nosuid,size=16m', '--workdir=/tmp', '--pull=never', 'node:24-alpine', 'sh', '-c', 'cat > index.html && timeout -s KILL 12 sh -c "$1"', 'sh', command], { windowsHide: true })
    let out = '', aborted = false
    function stop() {
      if (aborted) return
      aborted = true
      spawn('docker', ['rm', '-f', name], { windowsHide: true, stdio: 'ignore' }).on('error', () => { })
      child.kill()
    }
    const timer = setTimeout(stop, 18000)
    signal.addEventListener('abort', stop, { once: true })
    child.stdin.on('error', () => { })
    child.stdin.end(html)
    for (const s of [child.stdout, child.stderr]) s.on('data', b => { if (out.length < 32000) out += b; else stop() })
    child.on('error', reject)
    child.on('close', code => {
      clearTimeout(timer); signal.removeEventListener('abort', stop)
      if (aborted || code === null) reject(Error('Sandbox stopped'))
      else resolve('Exit ' + code + '\n' + out.slice(0, 12000))
    })
  })
}
