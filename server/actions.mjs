import { z } from 'zod'
import { find, fail, item, audit, get, run, saveSecret } from './db.mjs'
import { endpoint } from './models.mjs'
import { providerUrl } from './provider-url.mjs'
import { latest, audience, index } from './context.mjs'
import { putFile, inspect, validateTool } from './tools.mjs'
import { queueTask, validAssignment, enqueue, turns, cancel } from './worker.mjs'
import * as schema from '../shared/schema.mjs'

const fields = ['company', 'provider', 'team', 'agent', 'room', 'project', 'task', 'note']
export async function action(c, user, role, { op, id, data }) {
  const owner = role === 'owner'
  if (role === 'viewer' || !owner && ['company', 'member', 'provider', 'disconnect', 'approveTool', 'removeMember', 'control'].includes(op)) fail('Owner permission required', 403)
  const log = (event, detail) => audit(c, user.name, event, detail)
  const lookup = name => find(c[name], id)
  const checkMembers = v => v.members.forEach(i => find(c.agents, i))
  if (fields.includes(op)) {
    const v = schema[op].parse(data)
    const list = c[op === 'company' ? 'agents' : op + 's']
    const old = id ? find(list, id) : null
    if (op === 'company') {
      if (c.agents.some(a => !v.departments.includes(a.dept)) || c.rooms.some(r => r.dept && !v.departments.includes(r.dept)) || c.notes.some(n => n.scope === 'department' && !v.departments.includes(n.target))) fail('Department still in use')
      Object.assign(c, v); await log('Settings updated', v.name); return
    }
    if (v.members) checkMembers(v)
    if (op === 'agent') {
      if (v.manager) {
        let i = v.manager
        while (i) { if (i === id) fail('Reporting cycle'); i = find(c.agents, i).manager }
      }
      if (!c.departments.includes(v.dept)) fail('Invalid department')
      if (v.provider) find(c.providers, v.provider)
      if (c.agents.some(a => a.name.toLowerCase() === v.name.toLowerCase() && a.id !== id)) fail('Choose a unique name')
      if (old && c.jobs.some(j => j.agent === id && j.status === 'Running')) fail('Pause runs before editing')
      if (!old) v.used = 0
    }
    if (op === 'provider') {
      if (v.baseUrl) {
        if (v.kind !== 'Custom' || v.endpoint) fail('Choose one custom destination')
        v.baseUrl = providerUrl(v.baseUrl)
        schema.providerDraft.shape.key.parse(v.key)
      }
      endpoint(v)
      if (old && (v.kind !== old.kind || v.endpoint !== old.endpoint)) fail('Create a new connection to change destination')
      if (old?.hasKey && v.baseUrl !== (old.baseUrl || '') && !v.key) fail('Enter an API key for the new Base URL')
      if (!v.key && !old?.hasKey && !['Ollama', 'Custom'].includes(v.kind)) fail('API key required')
      v.hasKey = Boolean(v.key || old?.hasKey)
      if (old && c.jobs.some(j => j.status === 'Running' && (j.providerId || find(c.agents, j.agent).provider) === id)) fail('Provider busy')
    }
    if (op === 'project' && old) {
      if (c.tasks.some(t => t.project === id && !v.members.includes(t.agent)) || c.rooms.some(r => r.project === id && r.members.some(i => !v.members.includes(i)))) fail('Keep existing task and meeting members')
      v.approved = ''
    }
    if (op === 'task') {
      if (old) fail('Request a revision instead')
      validAssignment(c, v); v.status = 'Backlog'
      find(c.projects, v.project).approved = ''
    }
    if (op === 'room') {
      if (old) fail('Use participant controls')
      if (v.dept && !c.departments.includes(v.dept)) fail('Invalid department')
      if (v.kind === 'direct' && v.members.length !== 1 || v.kind !== 'channel' && !v.members.length) fail('Select participants')
      if (v.project) {
        const p = find(c.projects, v.project)
        if (v.kind === 'channel' || v.members.some(i => !p.members.includes(i))) fail('Choose project members only')
      }
      if (v.kind === 'direct') {
        const existing = c.rooms.find(r => r.kind === 'direct' && r.members[0] === v.members[0] && r.project === v.project)
        if (existing) return existing.id
      }
      v.muted = []
      if (v.kind === 'meeting') { v.started = v.scheduled ? 0 : Date.now(); v.ended = false }
    }
    if (op === 'note') {
      if (v.scope === 'department' && !c.departments.includes(v.target)) fail('Invalid department')
      if (['agent', 'project'].includes(v.scope)) find(c[v.scope + 's'], v.target)
    }
    const obj = old || item()
    if (op === 'provider') { if (v.key) await saveSecret(c.id, obj.id, v.key); delete v.key }
    Object.assign(obj, v)
    if (!old) list.push(obj)
    if (op === 'note') await index(c, obj)
    await log(op + ' ' + (old ? 'updated' : 'created'), v.name)
    return obj.id
  }
  switch (op) {
    case 'member': case 'removeMember': {
      const u = await get('SELECT id FROM users WHERE email=?', z.email().toLowerCase().parse(data.email))
      if (!u || u.id === user.id) fail('Select another registered account')
      if (op === 'member') await run('INSERT INTO members(company,"user",role) VALUES(?,?,?) ON CONFLICT(company,"user") DO UPDATE SET role=excluded.role', c.id, u.id, z.enum(['viewer', 'operator']).parse(data.role))
      else await run('DELETE FROM members WHERE company=? AND "user"=?', c.id, u.id)
      await log(op, data.email); break
    }
    case 'disconnect':
      if (c.jobs.some(j => j.status === 'Running' && j.providerId === id)) fail('Provider busy')
      if (c.agents.some(a => a.provider === id)) fail('Reassign employees first')
      await log('Disconnected', lookup('providers').name)
      c.providers = c.providers.filter(p => p.id !== id); await run('DELETE FROM vault WHERE company=? AND id=?', c.id, id); break
    case 'deleteNote':
      await log('Memory deleted', lookup('notes').name); c.notes = c.notes.filter(n => n.id !== id)
      await run('DELETE FROM vectors WHERE company=? AND id=?', c.id, id); break
    case 'deleteRecording':
      lookup('recordings'); c.recordings = c.recordings.filter(r => r.id !== id)
      await run('DELETE FROM blobs WHERE company=? AND id=?', c.id, id); await log('Recording deleted'); break
    case 'control': {
      const mode = z.enum(['pause', 'resume', 'stop']).parse(data)
      c.paused = mode !== 'resume'
      if (c.paused) cancel(c, () => true, mode === 'pause')
      if (mode === 'stop') {
        for (const r of c.requests.filter(r => r.status === 'Pending')) { r.status = 'Stopped'; find(c.tasks, r.task).status = 'Stopped' }
        for (const r of c.rooms.filter(r => r.kind === 'meeting' && !r.started)) r.ended = Date.now()
      }
      await log('Company ' + mode); break
    }
    case 'run': case 'revise': case 'approve': {
      const t = lookup('tasks')
      if (op === 'approve') {
        if (t.status !== 'Review') fail('Task is not ready for review')
        if (t.kind === 'QA' && t.file !== latest(c, t.project)?.id) fail('Run QA on the latest version')
        t.status = 'Done'
      } else {
        if (!['Backlog', 'Failed', 'Stopped', 'Review', 'Done'].includes(t.status)) fail('Task already in progress')
        if (op === 'revise') t.feedback = z.string().trim().min(1).max(5000).parse(data)
        if (t.status !== 'Backlog') t.scheduled = 0
        queueTask(c, t, true)
      }
      await log(op, t.name); break
    }
    case 'decision': {
      const j = lookup('jobs')
      if (j.status !== 'Approval') fail('Already handled')
      j.status = data === true ? 'Queued' : 'Stopped'; find(c.tasks, j.task).status = j.status; await log('Run ' + j.status); break
    }
    case 'approveTool': {
      const r = lookup('requests')
      if (r.status !== 'Pending') fail('Already handled')
      if (data === true) {
        validateTool(find(c.agents, r.agent), r)
        enqueue(c, { agent: r.agent, task: r.task, kind: 'tool', request: r.id }, true); r.status = 'Approved'
      } else { r.status = 'Rejected'; find(c.tasks, r.task).status = 'Stopped' }
      await log('Tool ' + r.status, r.tool); break
    }
    case 'final': {
      const p = lookup('projects'), f = latest(c, id), tasks = c.tasks.filter(t => t.project === id)
      if (!tasks.length || tasks.some(t => t.status !== 'Done')) fail('Complete all tasks and reviews first')
      if (f && (!f.checks.pass || !tasks.some(t => t.kind === 'QA' && t.file === f.id && t.checks?.pass))) fail('Pass QA on the latest version first')
      if ((f?.id || 'complete') !== data) fail('Refresh before approving')
      p.approved = data; await log('Final approval', p.name + ' · ' + data); break
    }
    case 'file': {
      const p = lookup('projects'), html = z.string().min(1).max(400000).parse(data)
      const f = await putFile(c, { name: 'index.html', artifact: true, project: id, text: true }, html)
      f.checks = inspect(html); c.files.push(f); p.approved = ''
      await log('Website version saved', p.name); return f.id
    }
    case 'assignChat': case 'message': {
      const m = schema.message.parse(data), r = find(c.rooms, m.room)
      if (!m.text && !m.file) fail('Empty message')
      if (r.ended || r.kind === 'meeting' && !r.started) fail('Meeting is not active')
      if (m.file && find(c.files, m.file).room !== r.id) fail('Attachment not in this room')
      if (m.thread && find(c.messages, m.thread).room !== r.id) fail('Invalid thread')
      if (r.kind === 'meeting') cancel(c, j => j.room === r.id)
      const msg = item({ ...m, author: user.name, user: user.id }); c.messages.push(msg)
      if (op === 'assignChat') {
        if (m.targets.length !== 1 || m.file) fail('Send a text request to one manager')
        await assignMessage(c, r, msg, m.targets[0], data.assign, log)
      } else if (m.targets.length) turns(c, r, m.targets, m.thread)
      await log('Message sent', r.name); return msg.id
    }
    case 'meeting': {
      const r = lookup('rooms')
      if (r.kind !== 'meeting' || r.ended) fail('Meeting unavailable')
      const { mode, agent } = z.object({ mode: z.enum(['mute', 'remove', 'start', 'interrupt', 'end']), agent: z.string().optional() }).parse(data)
      if (agent && !r.members.includes(agent)) fail('Invalid speaker')
      cancel(c, j => j.room === id && (!agent || agent === j.agent))
      if (mode === 'start') r.started = Date.now()
      if (mode === 'remove') r.members = r.members.filter(i => i !== agent)
      if (mode === 'mute') r.muted = r.muted.includes(agent) ? r.muted.filter(i => i !== agent) : [...r.muted, agent]
      if (mode === 'end') {
        r.ended = Date.now()
        const a = r.members.map(i => find(c.agents, i)).filter(a => a.active && !r.muted.includes(a.id)).sort((a, b) => Number(b.tools.includes('delegate')) - Number(a.tools.includes('delegate')))[0]
        if (a && c.messages.some(m => m.room === id)) enqueue(c, { agent: a.id, room: id, kind: 'summary' }, true)
      }
      await log('Meeting ' + mode, r.name); break
    }
    case 'planMessage': {
      const msg = lookup('messages'), r = find(c.rooms, msg.room)
      if (msg.plan) return msg.plan
      if (!msg.agent) fail('Choose a manager reply')
      return assignMessage(c, r, msg, msg.agent, data, log)
    }
    case 'planProject': {
      const p = lookup('projects'), a = find(c.agents, data.agent)
      if (c.tasks.some(t => t.project === id)) fail('This project already has tasks')
      if (!a.active || !p.brief.trim()) fail('Choose an active manager and provide a project brief')
      return plan(c, p, a, p.name, p.brief, log)
    }
    case 'delegate': {
      const r = lookup('rooms'), a = find(c.agents, data.agent), p = find(c.projects, r.project || data.project)
      if (r.kind !== 'meeting') fail('Choose a meeting')
      if (r.plan) return r.plan
      if (r.members.some(i => !p.members.includes(i))) fail('Choose a project that includes all participants')
      if (!r.project && data.share !== true) fail('Confirm sharing this transcript with the project')
      if (!r.members.includes(a.id) || !a.active || r.muted.includes(a.id)) fail('Choose an available participant')
      if (!c.messages.some(m => m.room === id && m.text.trim())) fail('Discuss the work before delegating')
      if (p.members.some(i => !r.members.includes(i)) && data.share !== true) fail('Confirm transcript sharing with project members')
      r.project = p.id
      if (data.end === true && !r.ended) await action(c, user, role, { op: 'meeting', id, data: { mode: 'end' } })
      const discussion = c.messages.filter(m => m.room === id).map(m => m.author + ': ' + m.text)
      r.plan = await plan(c, p, a, r.name, [r.agenda, ...discussion].join('\n').slice(-12000), log)
      return r.plan
    }
    default: fail('Unknown operation')
  }
}

async function plan(c, p, a, title, description, log) {
  const t = item({
    name: ('Plan · ' + title).slice(0, 120), kind: 'Plan', description,
    agent: a.id, project: p.id, priority: 'High', due: p.due, after: [], parent: '', scheduled: 0
  })
  c.tasks.push(t)
  queueTask(c, t, true)
  await log('Planning requested', p.name)
  return t.id
}

async function assignMessage(c, r, msg, agent, data, log) {
  const { project } = z.object({ project: z.uuid(), share: z.literal(true) }).parse(data)
  if (r.kind === 'meeting' || !msg.text.trim()) fail('Select a chat message with instructions')
  if (r.project && r.project !== project) fail('Choose the linked project')
  const p = find(c.projects, project), a = find(c.agents, agent)
  if (!a.active || !audience(c, r).includes(agent) || !a.tools.includes('delegate') || !p.members.includes(agent)) {
    fail('Choose an active manager in this chat and project')
  }
  msg.plan = await plan(c, p, a, r.name + ' · ' + msg.text.split('\n')[0], msg.text.slice(0, 12000), log)
  return msg.plan
}

