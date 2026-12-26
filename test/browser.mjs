import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const origin = 'http://127.0.0.1:4378', dir = mkdtempSync(join(tmpdir(), 'nexora-browser-'))
const upstream = createServer((req, res) => {
  if (req.headers.authorization !== 'Bearer browser-test-key') { res.writeHead(401); return res.end() }
  res.setHeader('Content-Type', 'application/json')
  if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'discovered-model' }] }))
  if (req.url === '/v1/chat/completions') return res.end(JSON.stringify({ choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] }))
  res.writeHead(404); res.end()
})
await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve))
const server = spawn(process.execPath, ['--import', './test/provider-network-fixture.mjs', 'server/index.mjs'], {
  env: { ...process.env, PORT: '4378', ORIGIN: origin, DATA_DIR: dir, SIGNUP_CODE: '', CUSTOM_ENDPOINTS: '{}', PROVIDER_FIXTURE_ORIGIN: 'http://127.0.0.1:' + upstream.address().port }, windowsHide: true
})
server.stderr.pipe(process.stderr)
let browser
try {
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', no) })
  browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', e => { if (e.type() === 'error') console.error(e.text().slice(0, 300)) })
  p.on('dialog', d => d.accept())
  p.setDefaultTimeout(6000)
  const click = name => p.getByRole('button', { name, exact: true }).last().click()
  const field = (name, val) => p.locator('[name="' + name + '"]').last().fill(val)
  const shot = async name => {
    if (!process.env.SCREENSHOTS) return
    mkdirSync('work', { recursive: true }); await p.waitForTimeout(420); await p.screenshot({ path: 'work/' + name + '.png' })
  }
  await p.goto(origin)
  await p.waitForSelector('h1')
  await shot('landing')
  await p.setViewportSize({ width: 390, height: 844 }); await shot('mobile')
  await click('Create your company')
  await field('name', 'Browser test'); await field('email', 'test@example.org'); await field('password', 'a-test-only-password')
  await click('Create account'); await p.getByText('Company name', { exact: true }).waitFor(); await field('name', 'Studio North'); await click('Create company')
  await p.getByText('On the floor').waitFor(); await shot('office-mobile')
  await p.setViewportSize({ width: 1440, height: 900 }); await shot('office')
  await click('Providers'); await click('Connect provider')
  await p.locator('select[name=kind]').selectOption({ label: 'Custom (OpenAI-Compatible)' })
  await field('name', 'Custom fixture'); await field('baseUrl', 'https://provider.fixture/v1')
  await shot('custom-provider')
  await field('key', 'wrong-key'); await click('Discover models')
  await p.getByRole('status').filter({ hasText: 'Upstream HTTP 401' }).waitFor()
  await field('key', 'browser-test-key'); await click('Discover models')
  await p.locator('datalist option').filter({ hasText: 'discovered-model' }).waitFor({ state: 'attached' })
  await field('model', 'manual-model'); await click('Test connection')
  await p.getByRole('status').filter({ hasText: 'model replied' }).waitFor()
  await click('Connect provider'); await p.waitForSelector('dialog', { state: 'detached' })
  await click('Test connection'); await p.getByText('Connected · model replied', { exact: true }).waitFor()
  await click('Edit')
  assert.equal(await p.locator('[name=key]').inputValue(), '')
  await click('Discover models')
  await p.locator('datalist option').filter({ hasText: 'discovered-model' }).waitFor({ state: 'attached' })
  await click('Save connection'); await p.waitForSelector('dialog', { state: 'detached' })
  await click('Connect provider')
  await p.locator('select[name=kind]').selectOption('Ollama')
  await click('Connect provider'); await p.waitForSelector('dialog', { state: 'detached' })
  await click('Employees')
  for (const [name, role] of [['Mira', 'Project manager'], ['Dev', 'Developer'], ['Jade', 'UI/UX designer'], ['Ira', 'QA tester']]) {
    await click('Recruit employee')
    await p.locator('select[name=template]').selectOption(role)
    await field('name', name)
    assert.equal(await p.locator('[name=model]').inputValue(), 'manual-model')
    if (name !== 'Mira') await p.locator('select[name=manager]').selectOption({ label: 'Mira' })
    await click('Recruit employee')
    await p.waitForSelector('dialog', { state: 'detached' })
  }
  await click('Org chart')
  assert.equal(await p.locator('.tree .person').count(), 4)
  await shot('chart')
  await click('Projects'); await click('New project'); await field('name', 'Launch site'); await field('brief', 'Design an accessible landing page.')
  for (const n of ['Mira', 'Dev', 'Jade', 'Ira']) await click(n)
  await click('Create project'); await p.getByText('Ready for a plan').waitFor(); await click('New task'); await field('name', 'Check scope')
  await p.locator('[name=run]').uncheck()
  await click('Create task'); await p.locator('.card').waitFor()
  await shot('project')
  await click('Meet'); await field('name', 'Team kickoff'); await click('Create meeting')
  await p.locator('.tiles').waitFor(); assert.equal(await p.locator('.tile').count(), 4)
  await shot('meeting')
  await p.locator('[title="Mute"]').first().click()
  await p.locator('[title="Unmute"]').waitFor()
  await click('End'); await p.locator('.tiles').waitFor({ state: 'detached' })
  await click('Knowledge'); await click('New memory'); await field('name', 'Requirements'); await field('body', 'Typography for the new site'); await click('Save changes')
  await p.getByText('Requirements', { exact: true }).waitFor()
  await p.reload(); await click('Projects'); await p.getByText('Launch site', { exact: true }).waitFor()
  await p.locator('[title="Change theme"]').click(); await shot('light')
  await p.locator('[title="Sign out"]').click()
  await p.getByText('Create your company', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser workflows passed')
} catch (e) {
  const page = browser?.contexts()[0]?.pages()[0];
  if (page) {
    console.log((await page.locator('body').innerText()).slice(-800));
    await page.screenshot({ path: 'work/failure.png' }).catch(() => { })
  }
  throw e
}
finally {
  await browser?.close();
  upstream.closeAllConnections()
  upstream.close()
  server.kill();
  if (server.exitCode === null) await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true })
}
