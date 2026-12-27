import { speakers, spokenText } from '../shared/speakers.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'

// Isolated transport fixture. No part of the live server imports this file.
test('BYOK transport fixture: permissions, meetings, delegation, versions, budget and recovery', { timeout: 85000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'nexora-test-')), origin = 'http://127.0.0.1:4379'
  const key = 'private-test-token', html = '<!doctype html><html lang="en"><head><title>Orchard</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Orchard</h1><button onclick="this.textContent=123">Test</button></body></html>'
  let dataDir = dir
  const seen = []
  let toolCalls = 0
  const upstream = createServer(async (req, res) => {
    if (req.url === '/integration') { toolCalls++; return res.end('approved tool result') }
    if (req.headers.authorization !== 'Bearer ' + key) { res.writeHead(401); return res.end() }
    if (req.url === '/redirect/models') {
      res.writeHead(302, { location: '/integration' }); return res.end()
    }
    if (['/models', '/v1/models'].includes(req.url)) return res.end(JSON.stringify({ data: [{ id: 'fixture' }] }))
    assert.equal(req.url, '/v1/chat/completions')
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    const { messages, model } = JSON.parse(Buffer.concat(chunks)), sys = messages[0].content
    if (sys === 'This is a connection test.') {
      assert.equal(model, 'manual-model')
      res.setHeader('Content-Type', 'application/json')
      return res.end(JSON.stringify({ choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] }))
    }
    const personal = sys.startsWith('You are a personal project manager')
    assert.equal(model, personal ? 'nvidia/nemotron-3.5-super-vl:free' : 'fixture')
    const input = JSON.parse(messages[1].content)
    if (!personal) seen.push(input)
    const [manager, designer, dev, qa] = personal ? [] : input.team
    let text = personal ? input.history.at(-1).text : 'Fixture turn ' + seen.length
    if (sys.includes('Decompose')) text = JSON.stringify({
      summary: 'Test plan', tasks: [
        { agent: designer.id, kind: 'Work', name: 'Design', description: 'Define text', after: [] },
        { agent: dev.id, kind: 'Website', name: 'Build', description: 'Build it', after: [0] },
        { agent: qa.id, kind: 'QA', name: 'Checks', description: 'Verify', after: [1] }]
    })
    if (sys.includes('Produce a complete')) text = html
    if (sys.includes('Summarize the meeting')) text = JSON.stringify({ summary: 'Fixture minutes', decisions: ['Proceed'], actions: [{ name: 'Review', agent: manager.id }] })
    if (input.task?.name === 'Integration' && !input.toolOutput) text = JSON.stringify({ tool: 'lookup', args: { query: 'hello' } })
    if (input.task?.name === 'Update page') {
      text = input.website.replace('Orchard', 'Garden')
      if (input.task.revision) await wait(500)
    }
    if (input.task?.name === 'Wait') await wait(950)
    res.setHeader('Content-Type', 'text/event-stream')
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\n')
    res.end('data: ' + JSON.stringify({ choices: [{ finish_reason: 'stop' }], usage: { prompt_tokens: 30, completion_tokens: 20, cost: 0.001 } }) + '\n\ndata: [DONE]\n\n')
  })
  await new Promise(ok => upstream.listen(0, '127.0.0.1', ok))
  const url = 'http://127.0.0.1:' + upstream.address().port
  let server
  async function start() {
    server = spawn(process.execPath, ['--import', './test/provider-network-fixture.mjs', process.env.TEST_PORTABLE ? 'runtime/index.mjs' : 'server/index.mjs'], {
      windowsHide: true, env: {
        ...process.env,
        PORT: '4379',
        ORIGIN: origin,
        DATA_DIR: dataDir,
        SIGNUP_CODE: '',
        CUSTOM_ENDPOINTS: JSON.stringify({ test: url }),
        PROVIDER_FIXTURE_ORIGIN: url,
        TOOLS_JSON: JSON.stringify({ lookup: { url: url + '/integration', type: 'http', description: 'Test' } })
      }
    })
    server.stderr.pipe(process.stderr)
    await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(Error('Server exited'))) })
  }
  async function stop() {
    if (server && server.exitCode === null) await new Promise(done => { server.once('exit', done); server.kill() })
  }
  t.after(async () => {
    await stop();
    upstream.closeAllConnections();
    upstream.close();
    rmSync(dir, { recursive: true, force: true })
  })
  await start()
  let cookie = '', company = ''
  async function api(route, d, status = 200) {
    const res = await fetch(origin + '/api/' + route + (route.includes('?') ? '&' : '?') + 'company=' + company, { method: d === undefined ? 'GET' : 'POST', headers: { cookie, origin, 'x-nexora': '1', 'content-type': 'application/json' }, body: JSON.stringify(d) })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    if (route.startsWith('preview') && res.ok) { assert.match(res.headers.get('content-security-policy'), /sandbox/); return res.text() }
    const json = await res.json()
    assert.equal(res.status, status, JSON.stringify(json).slice(0, 250)); return json
  }
  const cmd = async (op, data, id, status) => (await api('action', { op, data, id }, status)).id
  const state = () => api('state')
  async function until(check) {
    let c
    for (let i = 0; i < 75; i++) { c = await state(); if (check(c)) return c; await wait(100) }
    assert.fail(JSON.stringify(c.jobs.slice(-5)))
  }
  const signup = email => api('signup', { name: 'Owner', email, password: 'very-long-test-only' })
  await signup('owner@example.org')
  company = (await api('companies', { name: 'One' })).id
  const owner = cookie
  const baseUrl = 'https://provider.fixture/v1'
  const draft = { baseUrl, key }
  assert.deepEqual(await api('models', { draft }), { models: ['fixture'] })
  assert.deepEqual(await api('provider-test', { draft, model: 'manual-model' }), { connected: true })
  await api('models', { draft: { ...draft, key: 'invalid' } }, 502)
  await api('models', { draft: { ...draft, baseUrl: 'https://provider.fixture/redirect' } }, 502)
  assert.equal(toolCalls, 0)
  for (const invalid of ['http://provider.fixture', 'https://127.1', 'https://[::ffff:127.0.0.1]', 'https://mixed.fixture', 'https://user@provider.fixture', 'https://provider.fixture/v1?secret']) {
    await api('models', { draft: { ...draft, baseUrl: invalid } }, 400)
  }
  const config = { kind: 'Custom', endpoint: '', baseUrl, model: 'fixture', name: 'Custom fixture', key, input: 1, output: 2 }
  await cmd('provider', { ...config, baseUrl: 'https://mixed.fixture' }, undefined, 400)
  const provider = await cmd('provider', { ...config, baseUrl: baseUrl + '/' })
  assert.equal((await state()).providers.find(p => p.id === provider).baseUrl, baseUrl)
  assert.equal((await api('models', { id: provider })).models[0], 'fixture')
  assert.equal((await api('models', { id: provider, draft: { baseUrl, key: '' } })).models[0], 'fixture')
  await api('models', { id: provider, draft: { baseUrl: 'https://provider.fixture/other', key: '' } }, 400)
  await cmd('provider', { ...config, baseUrl: 'https://provider.fixture/other', key: '' }, provider, 400)
  const legacy = await cmd('provider', { ...config, endpoint: 'test', baseUrl: undefined, name: 'Legacy alias' })
  assert.equal((await api('models', { id: legacy })).models[0], 'fixture')
  assert(!JSON.stringify(await state()).includes(key))
  const db = new DatabaseSync(join(dir, 'nexora.sqlite'), { readOnly: true })
  assert(!db.prepare('SELECT ciphertext FROM vault').get().ciphertext.includes(key)); db.close()
  cookie = ''
  await signup('second@example.org')
  const other = cookie
  await api('state', undefined, 403)
  cookie = owner; await cmd('member', { role: 'viewer', email: 'second@example.org' })
  cookie = other; await cmd('control', 'stop', undefined, 403)
  await api('models', { draft }, 403)
  cookie = owner; await cmd('removeMember', { email: 'second@example.org' })
  const roster = []
  for (const [name, tools] of [['Manager', ['delegate']], ['Design', ['write', 'memory']], ['Dev', ['write', 'integration']], ['QA', ['test']]]) {
    const a = {
      name,
      role: name,
      model: 'fixture',
      avatar: '',
      skills: '',
      personality: '',
      instructions: '',
      responsibilities: '',
      voice: '',
      provider,
      manager: roster[0]?.id || '',
      dept: 'Engineering',
      active: true,
      retries: 0,
      budget: 50000,
      maxTokens: 2000,
      timeout: 20,
      autonomy: name === 'Design' ? 'Supervised' : 'Review',
      tools
    }
    roster.push({ ...a, id: await cmd('agent', a) })
  }
  const members = roster.map(a => a.id)
  await cmd('provider', { ...config, name: 'Personal', model: 'nvidia/nemotron-3.5-super-vl:free' })
  const history = [{ role: 'user', text: 'Private manager question' }]
  assert.deepEqual(await api('personal-chat', { history }), { answer: history[0].text })
  assert(!JSON.stringify(await state()).includes(history[0].text))
  await cmd('agent', { ...roster[0], manager: members[1] }, members[0], 400)
  const project = await cmd('project', { name: 'Site', brief: 'Landing page', due: '', members })
  const room = await cmd('room', { kind: 'meeting', name: 'Kickoff', members, project, dept: '', agenda: 'Site', scheduled: 0 })
  await cmd('note', { scope: 'agent', target: members[1], name: 'Private', body: 'not for other roles' })
  await cmd('note', { scope: 'project', target: project, name: 'Site', body: 'approved design brief' })
  await cmd('message', { room, text: 'Discuss the site', thread: '', file: '', targets: members })
  let c = await until(c => c.messages.length === 5)
  assert.equal(seen[3].history.length, 4)
  assert(seen.every(x => x.notes.length === 1 && x.notes[0].title === 'Site'))
  await cmd('meeting', { mode: 'end' }, room)
  await until(c => c.messages.at(-1)?.actions?.length)
  const planId = await cmd('delegate', { agent: members[0] }, room)
  assert.equal(await cmd('delegate', { agent: members[0], end: true }, room), planId)
  c = await until(c => c.tasks.length === 4)
  assert.equal(c.tasks[1].status, 'Approval')
  await cmd('decision', true, c.jobs.find(j => j.status === 'Approval').id)
  c = await until(c => c.tasks.at(-1)?.status === 'Review')
  assert(c.tasks.at(-1).checks.pass)
  assert.equal(c.usage[0].reported, 0.001)
  const file = c.files.at(-1)
  assert.equal(await api('preview?id=' + file.id), html)
  if (process.env.PREVIEW_BROWSER) {
    const { chromium } = await import('playwright')
    const b = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
    try {
      const page = await b.newPage()
      await page.context().addCookies([{ name: 'nexora', value: cookie.split('=')[1], url: origin }])
      await page.goto(origin)
      await page.getByRole('button', { name: 'Skip tutorial' }).click()
      await page.getByRole('button', { name: 'Projects', exact: true }).click()
      await page.getByRole('heading', { name: 'Site', exact: true }).click()
      await page.getByRole('button', { name: 'Preview', exact: true }).click()
      const frame = page.frameLocator('iframe')
      await frame.locator('h1').waitFor({ timeout: 4500 })
      await page.getByLabel(/Enable JavaScript/).check()
      await frame.getByText('Test', { exact: true }).click()
      await frame.getByText('123', { exact: true }).waitFor({ timeout: 4500 })
      console.log('Isolated browser preview interacted successfully')
    } finally { await b.close() }
  }
  await cmd('final', file.id, project, 400)
  for (const t of c.tasks) await cmd('approve', null, t.id)
  await cmd('final', file.id, project)
  assert.equal((await state()).projects[0].approved, file.id)
  const next = await cmd('file', html.replace('<h1>', '<h2>'), project)
  await cmd('final', next, project, 400)
  c = await state(); assert.equal(c.files.at(-1).checks.pass, false)
  const task = async (name, agent = members[2], scheduled = 0) => cmd('task', {
    name,
    project,
    agent,
    kind: 'Work',
    priority: 'Medium',
    description: '',
    after: [],
    parent: '',
    due: '',
    scheduled
  })
  const update = await task('Update page')
  await cmd('run', null, update)
  c = await until(c => c.tasks.at(-1).status === 'Review')
  const version = c.files.at(-1)
  assert.equal(version.name, 'index.html')
  assert.equal(version.task, update)
  assert.equal(await api('preview?id=' + version.id), html.replace('<h1>', '<h2>').replace('Orchard', 'Garden'))
  assert.equal(await api('preview?id=' + file.id), html)
  await cmd('revise', 'Retain previous edits', update)
  await until(c => c.jobs.at(-1).tokens)
  const newer = await cmd('file', html, project)
  c = await until(c => c.tasks.at(-1).status === 'Failed')
  assert.match(c.jobs.at(-1).error, /newer version/)
  assert.equal(c.files.at(-1).id, newer)
  const integration = await task('Integration')
  await cmd('run', null, integration)
  c = await until(c => c.requests.length === 1)
  assert.equal(toolCalls, 0)
  await cmd('approveTool', true, c.requests[0].id)
  await until(c => c.tasks.at(-1).status === 'Review')
  assert.equal(toolCalls, 1)
  assert.equal(seen.at(-1).toolOutput, 'approved tool result')
  await cmd('approveTool', true, c.requests[0].id, 400)
  const dm = await cmd('room', { kind: 'direct', name: 'Manager', members: [members[0]], project: '', dept: '', agenda: '', scheduled: 0 })
  const request = { room: dm, text: 'Draft the plan', thread: '', file: '', targets: [members[0]] }
  await cmd('assignChat', { ...request, assign: { project, share: false } }, undefined, 400)
  await cmd('assignChat', { ...request, targets: [members[2]], assign: { project, share: true } }, undefined, 400)
  await cmd('message', request)
  const proposal = (await until(c => c.messages.at(-1)?.room === dm && c.messages.at(-1).agent)).messages.at(-1)
  await cmd('planMessage', { project, share: false }, proposal.id, 400)
  const linked = await cmd('planMessage', { project, share: true }, proposal.id)
  assert.equal(await cmd('planMessage', { project, share: true }, proposal.id), linked)
  c = await until(c => c.tasks.filter(t => t.parent === linked).length === 3)
  assert.equal(c.tasks.find(t => t.id === linked).description, proposal.text)
  const w = await task('Wait')
  await cmd('run', null, w)
  await until(c => c.jobs.at(-1)?.tokens > 0)
  await cmd('control', 'stop'); await wait(1100)
  c = await state(); assert.equal(c.tasks.at(-1).status, 'Stopped'); assert.equal(c.reserved, 0)
  await cmd('agent', { ...roster[0], budget: 1 }, members[0])
  const limited = await task('Limited', members[0])
  await cmd('run', null, limited); await cmd('control', 'resume')
  c = await until(c => c.jobs.at(-1)?.status === 'Failed')
  assert.match(c.jobs.at(-1).error, /budget/)
  const scheduled = await task('Scheduled', members[2], Date.now() + 1800)
  await cmd('run', null, scheduled)
  await stop(); await start()
  c = await until(c => c.tasks.at(-1).status === 'Review')
  assert.equal(c.tasks.at(-1).name, 'Scheduled')
  await cmd('company', { ...c, limit: 0.000001 })
  const expensive = await task('Exceeds budget')
  const priorCalls = seen.length
  await cmd('run', null, expensive)
  c = await until(c => c.jobs.at(-1)?.status === 'Failed')
  assert.match(c.jobs.at(-1).error, /spending limit/)
  assert.equal(priorCalls, seen.length)
  const snap = join(dir, 'snap')
  execFileSync(process.execPath, ['server/backup.mjs'], { env: { ...process.env, DATA_DIR: dir, BACKUP_DIR: snap }, windowsHide: true })
  await stop()
  dataDir = join(dir, 'restored')
  mkdirSync(dataDir)
  copyFileSync(join(snap, readdirSync(snap)[0]), join(dataDir, 'nexora.sqlite'))
  if (!process.env.MASTER_KEY) copyFileSync(join(dir, 'master.key'), join(dataDir, 'master.key'))
  await start()
  assert.equal((await state()).tasks.at(-1).name, 'Exceeds budget')
  assert.equal((await api('models', { id: provider })).models[0], 'fixture')
})

test('meeting replies stay targeted unless the user explicitly invites others', () => {
  const people = ['Bot 1', 'Manager Bot 1', 'UI Bot 1', 'UI Bot'].map((name, i) =>
    ({ name, id: String(i), tools: i === 1 ? ['delegate'] : [], active: true }))
  const reply = (text, selected) => speakers(people, text, 'meeting', selected).map(a => a.name)
  assert.deepEqual(reply('Any updates?'), ['Manager Bot 1'])
  assert.deepEqual(reply('Hey manager, can you check with Bot 1?', '2'), ['Manager Bot 1'])
  assert.deepEqual(reply('Any updates?', '0'), ['Bot 1'])
  assert.deepEqual(reply('UI Bot 1, what next?'), ['UI Bot 1'])
  assert.deepEqual(reply('@UI Bot 1 check with @Manager Bot 1'), ['Manager Bot 1', 'UI Bot 1'])
  people[1].muted = true
  assert.deepEqual(reply('@Manager Bot 1'), [])
  assert.equal(reply('@all updates?').length, 3)
})

test('speech drops Markdown while preserving names and punctuation', () => {
  assert.equal(spokenText('## **Update**\n- Created **Custom**.\n- Assigned **UI Bot 1**.'), 'Update. Created Custom. Assigned UI Bot 1.')
  assert.equal(spokenText('Read [the brief](https://example.com) for **details**.'), 'Read the brief for details.')
})
