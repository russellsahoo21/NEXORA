import { connectStore } from './store.mjs'
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { randomBytes, createHash, createCipheriv, createDecipheriv, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { EventEmitter } from 'node:events'

export const dir = process.env.DATA_DIR || 'data'
mkdirSync(dir, { recursive: true, mode: 0o700 })
export const { get, all, run, tx, remote } = await connectStore(dir)
const keyFile = dir + '/master.key'
if (remote && !process.env.MASTER_KEY) throw Error('Set MASTER_KEY for PostgreSQL')
if (!process.env.MASTER_KEY && !existsSync(keyFile)) {
  if (await get('SELECT 1 FROM vault LIMIT 1')) throw Error('Restore master.key before starting')
  writeFileSync(keyFile, randomBytes(32).toString('base64'), { mode: 0o600, flag: 'wx' })
}
const key = Buffer.from(process.env.MASTER_KEY || readFileSync(keyFile, 'utf8'), 'base64')
if (key.length !== 32) throw Error('MASTER_KEY must be 32 random bytes in base64')
export const id = randomUUID
export const digest = x => createHash('sha256').update(x).digest('hex')
export const fail = (message, status = 400) => { throw Object.assign(Error(message), { status }) }
export const find = (list, i) => list.find(x => x.id === i) ?? fail('Record unavailable', 404)
export const item = (data = {}) => ({ ...data, id: id(), time: Date.now() })
export const events = new EventEmitter()
events.setMaxListeners(0)
export function saveSecret(company, provider, value) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(company + provider))
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return run('INSERT INTO vault VALUES(?,?,?) ON CONFLICT(company,id) DO UPDATE SET ciphertext=excluded.ciphertext', company, provider, Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64'))
}
export async function secret(company, provider) {
  const row = await get('SELECT ciphertext FROM vault WHERE company=? AND id=?', company, provider)
  if (!row) return ''
  const b = Buffer.from(row.ciphertext, 'base64'), c = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12))
  c.setAAD(Buffer.from(company + provider))
  c.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString()
}
let hashing = 0
export async function password(text, stored) {
  if (hashing >= (process.env.RENDER ? 1 : 3)) fail('Sign-in busy. Try again shortly.', 429)
  hashing++
  try {
    const [salt, expected] = stored?.split('.') || [randomBytes(16).toString('hex')]
    const hash = await promisify(scrypt)(text, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 })
    return stored ? timingSafeEqual(hash, Buffer.from(expected, 'hex')) : salt + '.' + hash.toString('hex')
  } finally { hashing-- }
}
export const read = async (cid, lock = false) => JSON.parse((await get('SELECT state FROM companies WHERE id=?' + (remote && lock ? ' FOR UPDATE' : ''), cid))?.state ?? fail('Company unavailable', 404))
export const audit = (c, actor, event, detail = '') => run('INSERT INTO audit(company,actor,event,detail,time) VALUES(?,?,?,?,?)', c.id, actor, event, String(detail).slice(0, 250), Date.now())
export async function mutate(cid, fn) {
  const result = await tx(async () => {
    const c = await read(cid, true), r = await fn(c)
    c.revision++
    const pending = c.jobs.some(j => j.status === 'Queued') || c.rooms.some(r => r.kind === 'meeting' && r.scheduled && !r.started && !r.ended)
    await run('UPDATE companies SET state=?,pending=? WHERE id=?', JSON.stringify(c), Number(!c.paused && pending), cid)
    return r
  })
  events.emit(cid, 'sync', {})
  return result
}
export async function create(user, name) {
  const c = {
    id: id(),
    revision: 1,
    name,
    objectives: '',
    color: '#8969fc',
    departments: ['Leadership', 'Engineering', 'Design', 'Quality', 'Operations'],
    teams: [],
    paused: false,
    limit: 0,
    spent: 0,
    reserved: 0,
    agents: [],
    providers: [],
    projects: [],
    tasks: [],
    rooms: [],
    messages: [],
    notes: [],
    files: [],
    jobs: [],
    usage: [],
    requests: [],
    recordings: []
  }
  c.rooms.push(item({ kind: 'channel', name: 'General', members: [], dept: '', project: '', muted: [] }))
  await tx(async () => {
    await run('INSERT INTO companies(id,state,pending) VALUES(?,?,0)', c.id, JSON.stringify(c));
    await run('INSERT INTO members(company,"user",role) VALUES(?,?,?)', c.id, user.id, 'owner');
    await audit(c, user.name, 'Company created', name)
  })
  return c.id
}
