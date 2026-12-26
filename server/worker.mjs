import { websiteSource } from '../shared/deliverable.mjs'
import { all, read, mutate, item, audit, fail, find, events } from './db.mjs'
import { generate } from './models.mjs'
import { latest, prompt, audience, index, editsSite } from './context.mjs'
import { putFile, body, inspect, execute, validateTool } from './tools.mjs'
import * as schema from '../shared/schema.mjs'

const running = new Map()
const pending = ['Queued', 'Running', 'Approval']
const clean = s => s.replace(/^```\w*\s*/, '').replace(/\s*```$/, '').trim()
export function validAssignment(c, t) {
  const p = find(c.projects, t.project), a = find(c.agents, t.agent)
  if (!p.members.includes(a.id)) fail('Assign a project member')
  const need = { Plan: 'delegate', Website: 'write', QA: 'test' }[t.kind]
  if (need && !a.tools.includes(need)) fail(a.name + ' needs ' + need + ' permission')
  for (const d of [...t.after, t.parent].filter(Boolean)) if (find(c.tasks, d).project !== p.id || d === t.id) fail('Invalid dependency')
  return a
}
export function enqueue(c, data, authorize = false) {
  const a = find(c.agents, data.agent)
  const j = item({ ...data, status: a.autonomy === 'Supervised' && !authorize ? 'Approval' : 'Queued', tries: 0, at: data.at || Date.now() })
  c.jobs.push(j)
  if (j.task) find(c.tasks, j.task).status = j.status
  return j
}
export function queueTask(c, t, authorize = false) {
  validAssignment(c, t)
  if (c.jobs.some(j => j.task === t.id && pending.includes(j.status))) fail('Already queued')
  find(c.projects, t.project).approved = ''
  return enqueue(c, { agent: t.agent, task: t.id, kind: 'task', at: t.scheduled }, authorize)
}
export function turns(c, r, targets, thread = '', kind = 'chat') {
  if (c.paused) fail('Resume the company first')
  if (r.ended) fail('Meeting ended')
  if (targets.length > 20) fail('Mention up to 20 speakers')
  const members = audience(c, r)
  for (const agent of targets) {
    if (!members.includes(agent) || r.muted.includes(agent) || !find(c.agents, agent).active) fail('Speaker unavailable')
    enqueue(c, { room: r.id, agent, kind, thread }, true)
  }
}
function transition(c, j, s) {
  j.status = s
  if (j.task) find(c.tasks, j.task).status = s
}
export function cancel(c, test, requeue = false) {
  for (const j of c.jobs.filter(j => pending.includes(j.status) && test(j))) {
    running.get(j.id)?.abort()
    if (j.kind === 'tool' && (!requeue || j.status === 'Running')) find(c.requests, j.request).status = 'Stopped'
    if (requeue && j.status !== 'Running') continue
    transition(c, j, requeue && j.kind !== 'tool' ? 'Queued' : 'Stopped')
  }
}
function release(c, j, a) {
  c.reserved = Math.max(0, c.reserved - (j.reserve || 0))
  a.held = Math.max(0, (a.held || 0) - (j.tokens || 0))
  j.tokens = 0; j.reserve = 0
}
function account(c, j, a, result) {
  const u = item({
    agent: a.id, model: j.model, provider: j.provider, job: j.id, input: result?.input ?? j.tokens, output: result?.output ?? 0, reported: result?.reported ?? null,
    estimatedTokens: result?.estimatedTokens ?? true, estimate: result ? (result.input * j.inputRate + result.output * j.outputRate) / 1e6 : j.reserve, uncertain: !result
  })
  c.usage.push(u)
  c.spent += u.reported ?? u.estimate
  a.used += u.input + u.output
  release(c, j, a)
}
function message(c, j, a, text) {
  const m = item({ room: j.room, agent: a.id, author: a.name, text, thread: j.thread || '' })
  c.messages.push(m)
  if (j.kind === 'summary') find(c.rooms, j.room).minutes = m.id
  return m
}
function finish(c, j, a, raw) {
  if (j.kind === 'chat') { message(c, j, a, raw); return }
  if (j.kind === 'summary') {
    const s = schema.summary.parse(JSON.parse(clean(raw)))
    Object.assign(message(c, j, a, s.summary), { decisions: s.decisions, actions: s.actions })
    return
  }
  const t = find(c.tasks, j.task), p = find(c.projects, t.project)
  let result = raw
  const site = editsSite(t, a) ? websiteSource(raw) : ''
  if (t.kind === 'Plan') {
    const plan = schema.plan.parse(JSON.parse(clean(raw))), sub = []
    for (const entry of plan.tasks) {
      const after = entry.after.map(n => sub[n]?.id ?? fail('Invalid plan dependency'))
      const agent = c.agents.find(a => a.id === entry.agent || a.name === entry.agent)?.id ?? fail('Unknown delegate')
      const child = item({ ...entry, agent, after, priority: t.priority, due: t.due, scheduled: 0, parent: t.id, project: t.project })
      const member = find(c.agents, agent)
      if (!p.members.includes(agent) || entry.kind === 'Website' && !member.tools.includes('write') || entry.kind === 'QA' && !member.tools.includes('test')) fail('Invalid delegate or tool permission')
      sub.push(child)
    }
    c.tasks.push(...sub)
    for (const child of sub) queueTask(c, child)
    result = plan.summary
    audit(c, a.name, 'Tasks delegated', sub.length + ' · ' + p.name)
  } else if (t.kind === 'Work' && raw.includes('"tool"') && !j.output) {
    let req
    try { req = schema.request.safeParse(JSON.parse(clean(raw))).data } catch { }
    if (req) {
      validateTool(a, req)
      const r = item({ ...req, task: t.id, agent: a.id, status: 'Pending', file: latest(c, t.project)?.id })
      c.requests.push(r); t.status = 'Approval'; j.status = 'Done'
      audit(c, a.name, 'Tool requested', r.tool)
      return
    }
  }
  if (t.kind === 'Website' || site) {
    if (latest(c, t.project)?.id !== j.file) fail('A newer version was saved. Run again to apply changes to it.')
    const html = site || clean(raw)
    if (!/^<!doctype html/i.test(html) || !/<\/html>$/i.test(html)) fail('Provider returned incomplete HTML')
    const f = putFile(c, { project: t.project, task: t.id, name: 'index.html', artifact: true, text: true }, html)
    f.checks = inspect(html)
    c.files.push(f); p.approved = ''; t.file = f.id
    result = 'Generated index.html · ' + f.checks.tests.filter(x => x.pass).length + '/' + f.checks.tests.length + ' static checks passed.'
  } else if (t.kind === 'QA') {
    if (j.file !== latest(c, p.id)?.id) fail('Website changed during review. Run again.')
    t.checks = j.checks; t.file = j.file
  } else if (t.kind === 'Work' && a.tools.includes('write')) {
    t.file = undefined
    c.files.push(putFile(c, { project: p.id, task: t.id, name: 'deliverable.md', artifact: true, text: true }, raw))
  }
  t.result = result
  if (a.tools.includes('memory')) {
    const n = item({ name: t.name, scope: 'agent', target: a.id, project: t.project, task: t.id, body: result.slice(0, 1600) })
    c.notes.push(n); index(c, n)
  }
  j.status = 'Done'
  t.status = t.kind === 'QA' && !t.checks.pass ? 'Failed' : a.autonomy === 'Autonomous' && t.kind !== 'Website' && !site ? 'Done' : 'Review'
  if (t.status === 'Failed') { j.status = 'Failed'; j.error = 'Static checks failed. Request changes to the website.' }
}
const cost = (input, max, p) => (input * p.input + max * p.output) / 1e6
async function runJob(cid, jid, controller) {
  const signal = controller.signal
  let result
  const state = () => { const c = read(cid), j = find(c.jobs, jid), a = find(c.agents, j.agent); return { c, j, a } }
  try {
    const { c, j, a } = state()
    if (j.task) validAssignment(c, find(c.tasks, j.task))
    if (j.kind === 'tool') {
      const r = find(c.requests, j.request)
      const output = await execute(a, r, AbortSignal.any([signal, AbortSignal.timeout(30000)]), r.file ? body(cid, r.file) : '')
      mutate(cid, c => {
        const j = find(c.jobs, jid)
        if (j.status !== 'Running') return
        Object.assign(find(c.requests, j.request), { status: 'Executed', output })
        j.status = 'Done'
        enqueue(c, { task: j.task, agent: j.agent, kind: 'task', output: output || 'No output' }, true)
        audit(c, a.name, 'Tool executed', r.tool)
      })
      return
    }
    const p = c.providers.find(p => p.id === a.provider) ?? fail('Connect a provider for ' + a.name)
    const t = c.tasks.find(t => t.id === j.task)
    if (editsSite(t, a)) j.file = latest(c, t.project)?.id
    if (t?.kind === 'QA') {
      const f = latest(c, t.project) ?? fail('Generate a website before QA')
      j.file = f.id; j.checks = inspect(body(cid, f.id))
    }
    const ctx = await prompt(c, j, a, signal)
    signal.throwIfAborted()
    mutate(cid, c => {
      const job = find(c.jobs, jid), agent = find(c.agents, a.id)
      if (job.status !== 'Running' || c.paused || !agent.active) fail('Run stopped')
      const input = Buffer.byteLength(ctx.system + ctx.user) + 128, tokens = input + a.maxTokens, reserve = cost(input, a.maxTokens, p)
      if (agent.budget && agent.used + (agent.held || 0) + tokens > agent.budget) fail('Employee token budget too low for this run')
      if (c.limit && (!p.input || !p.output || c.spent + c.reserved + reserve > c.limit)) fail('Set both model rates or raise the company spending limit')
      c.reserved += reserve; agent.held = (agent.held || 0) + tokens
      Object.assign(job, {
        model: a.model,
        provider: p.name,
        inputRate: p.input,
        outputRate: p.output,
        reserve,
        tokens,
        checks: j.checks,
        file: j.file
      })
    })
    result = await generate(cid, p, a, ctx, AbortSignal.any([signal, AbortSignal.timeout(a.timeout * 1000)]), delta => {
      if (j.kind === 'chat' && !signal.aborted) events.emit(cid, 'delta', { id: jid, room: j.room, agent: a.id, delta })
    })
    mutate(cid, c => {
      const job = find(c.jobs, jid), agent = find(c.agents, j.agent)
      account(c, job, agent, result)
      if (job.status !== 'Running' || signal.aborted) return
      finish(c, job, agent, result.text)
      if (job.status === 'Running') job.status = 'Done'
      audit(c, agent.name, 'Run ' + job.status.toLowerCase(), t?.name || j.kind)
    })
  } catch (e) {
    mutate(cid, c => {
      const j = find(c.jobs, jid), a = find(c.agents, j.agent)
      if (j.tokens) account(c, j, a, result)
      if (j.status !== 'Running' || signal.aborted) return
      j.error = e.status ? e.message : e.name === 'TimeoutError' ? 'Run timed out' : e.name === 'ZodError' || e.name === 'SyntaxError' ? 'Invalid model output. Retry or change model.' : 'Connection or execution failed. Check host settings.'
      const retry = j.kind !== 'tool' && j.tries <= a.retries && e.status !== 400
      if (retry) j.at = Date.now() + 2000 * 2 ** j.tries
      if (j.kind === 'tool') find(c.requests, j.request).status = 'Failed'
      transition(c, j, retry ? 'Queued' : 'Failed')
      audit(c, a.name, retry ? 'Retry scheduled' : 'Run failed', j.error)
    })
  } finally { running.delete(jid); wake() }
}
function eligible(c, j) {
  if (j.status !== 'Queued' || j.at > Date.now() || running.has(j.id)) return false
  const a = find(c.agents, j.agent)
  if (!a.active || c.jobs.some(x => x.status === 'Running' && (x.agent === a.id || j.room && x.room === j.room))) return false
  if (j.room && c.jobs.some(x => x.room === j.room && x.status === 'Queued' && c.jobs.indexOf(x) < c.jobs.indexOf(j))) return false
  if (j.task) {
    const t = find(c.tasks, j.task)
    if (t.after.some(id => !['Done', 'Review'].includes(find(c.tasks, id).status))) return false
    if (t.kind === 'Website' && c.tasks.some(x => x.project === t.project && x.kind === 'Website' && x.status === 'Running')) return false
  }
  return true
}
let scheduled = false
function wake() {
  if (scheduled) return
  scheduled = true
  setImmediate(() => {
    scheduled = false
    for (const { id: cid } of all('SELECT id FROM companies WHERE pending=1')) {
      const c = read(cid)
      for (const r of c.rooms.filter(r => r.kind === 'meeting' && !r.started && !r.ended && r.scheduled && r.scheduled <= Date.now())) {
        mutate(cid, c => {
          const room = find(c.rooms, r.id); room.started = Date.now()
          turns(c, room, audience(c, room).filter(i => find(c.agents, i).active && !room.muted.includes(i)).slice(0, 20))
          audit(c, 'Scheduler', 'Meeting started', r.name)
        })
      }
      for (const j of c.jobs) {
        if (running.size >= 4) return
        if (!eligible(c, j)) continue
        j.status = 'Running'
        mutate(cid, c => {
          const job = find(c.jobs, j.id);
          transition(c, job, 'Running');
          job.tries++;
          job.error = '';
          audit(c, find(c.agents, j.agent).name, 'Run started', j.kind)
        })
        const controller = new AbortController()
        running.set(j.id, controller)
        void runJob(cid, j.id, controller)
      }
    }
  })
}
export function startWorker() {
  for (const { id } of all('SELECT id FROM companies')) {
    if (read(id).jobs.some(j => j.status === 'Running' || j.tokens) || all('SELECT pending FROM companies WHERE id=?', id)[0].pending) mutate(id, c => {
      for (const j of c.jobs) {
        if (j.tokens) account(c, j, find(c.agents, j.agent), null)
        if (j.status === 'Running') {
          transition(c, j, j.kind === 'tool' ? 'Stopped' : 'Queued')
          if (j.kind === 'tool') find(c.requests, j.request).status = 'Unknown'
        }
      }
    })
  }
  wake(); setInterval(wake, 1000).unref()
}
export { wake }
