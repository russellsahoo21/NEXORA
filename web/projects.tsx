import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Download, FileText, Monitor, Play, X } from 'lucide-react'
import { zipSync } from 'fflate'
import { Add, Avatar, Empty, Field, Form, Heading, Multi, Select, Tabs, Tag, latest, url, useApp, when, type Task, type Modal, type Doc } from './ui'
const done = (tasks: Task[]) => tasks.filter(t => t.status === 'Done').length
const date = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
function Calendar({ tasks }: { tasks: Task[] }) {
  const { open } = useApp(), [offset, move] = useState(0), first = new Date()
  first.setDate(1); first.setMonth(first.getMonth() + offset)
  const start = new Date(first); start.setDate(1 - first.getDay())
  return <article>
    <div className="row between">
      <button title="Previous month" onClick={() => move(offset - 1)}><ChevronLeft /></button>
      <h3>{first.toLocaleDateString([], { month: 'long', year: 'numeric' })}</h3>
      <button title="Next month" onClick={() => move(offset + 1)}><ChevronRight /></button>
    </div>
    <div className="scroll">
      <div className="calendar">
        {'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(d => <b key={d}>{d}</b>)}
        {Array.from({ length: 42 }, (_, i) => {
          const d = new Date(start); d.setDate(start.getDate() + i)
          return <div className={d.getMonth() !== first.getMonth() ? 'dim' : ''} key={i}>
            {d.getDate()}
            {tasks.filter(t => t.due === date(d)).map(t => <button key={t.id} onClick={() => open('Task details', t.id)}>{t.name}</button>)}
          </div>
        })}
      </div>
    </div>
    <p>{tasks.filter(t => !t.due).length} tasks without a deadline</p>
  </article>
}
function TaskRow({ t, card = false }: { t: Task, card?: boolean }) {
  const { c, open } = useApp()
  return <button className={card ? 'card' : 'task'} onClick={() => open('Task details', t.id)}>
    <strong>{t.name}</strong>
    <div className="row wrap">
      <Tag s={t.priority} />
      <Tag s={t.status} />
      <small>{t.due}</small>
      <Avatar a={c.agents.find(x => x.id === t.agent)} size={26} />
    </div>
  </button>
}
export function Projects() {
  const { c, selected, go, open, act, notify } = useApp(), [tab, set] = useState('Board')
  const p = c.projects.find(p => p.id === selected)
  if (!p) return <><Heading title="Projects" desc="From brief to approved deliverable">
    <Add onClick={() => open('New project')}>New project</Add>
  </Heading><div className="grid two">
      {c.projects.map(p => {
        const list = c.tasks.filter(t => t.project === p.id)
        return <button className="project" key={p.id} onClick={() => go('Projects', p.id)}>
          <div className="row between"><h2>{p.name}</h2><ChevronRight /></div>
          <p>{p.brief.slice(0, 200)}</p>
          <progress max={list.length || 1} value={done(list)} />
          <div className="row between">
            <small>{done(list)} of {list.length} complete</small>
            <Tag s={p.approved ? 'Approved' : p.due || 'Open'} />
          </div>
        </button>
      })}
    </div>
    {!c.projects.length && <Empty title="Start with a brief">Invite employees, assign work and review the results here.</Empty>}</>
  const tasks = c.tasks.filter(t => t.project === p.id), files = c.files.filter(f => f.project === p.id), f = latest(c, p.id), passed = !f || tasks.some(t => t.kind === 'QA' && t.file === f.id && t.checks?.pass && t.status === 'Done')
  const groups = [['Backlog', 'Stopped'], ['Queued', 'Approval'], ['Running'], ['Review', 'Failed'], ['Done']]
  const counts = groups.map(g => tasks.filter(t => g.includes(t.status)))
  const timeline = tasks.slice().sort((a, b) => a.time - b.time), start = timeline[0]?.time || Date.now(), end = Math.max(start + 86400000, ...tasks.map(t => Date.parse(t.due) || t.time + 86400000))
  return <><button className="plain" onClick={() => go('Projects')}><ArrowLeft />All projects</button>
    <Heading title={p.name} desc={p.brief}>
      <button onClick={() => open('Edit project', p.id)}>Edit</button>
      <button onClick={() => open('New meeting', undefined, { project: p.id })}>Meet</button>
      <Add onClick={() => open('New task', p.id)}>New task</Add>
    </Heading>
    <div className="report">
      <div>
        <strong>{done(tasks)} / {tasks.length} complete</strong>
        <p>
          {counts[2].length} running · {counts[3].length} in review or failed · {tasks.filter(t => t.due && t.due < date(new Date()) && t.status !== 'Done').length} overdue</p>
      </div>
      {f && <button onClick={() => open('Website', f.id)}><Monitor />Preview</button>}
      {p.approved ? <Tag s="Approved" /> : <button className="primary" disabled={!tasks.length || done(tasks) !== tasks.length || !passed} onClick={async () => {
        if (confirm('Approve this project and its current deliverables?')) { await act('final', f?.id || 'complete', p.id); notify('Project approved') }
      }}>
        <Check />
        Approve final</button>}
    </div>
    {!passed && <p>Run a QA task on the current website before final approval.</p>}
    <Tabs items={['Board', 'List', 'Calendar', 'Timeline', 'Files']} value={tab} set={set} />
    {tab === 'Files' ? <article>
      <h2>Deliverable history</h2>
      {files.slice().reverse().map(f => <div key={f.id} className="line">
        <FileText />
        <div>{f.name}<small>{when(f.time)}</small></div>
        {f.checks && <button onClick={() => open('Website', f.id)}>Inspect</button>}
        <a className="btn" href={url('file', c.id) + '&id=' + f.id} download={f.name}><Download /></a>
      </div>)}
      {!files.length && <Empty title="No files yet" />}
    </article> :
      !tasks.length ? <Empty title="Ready for a plan" action={<button onClick={() => open('New task', p.id, { kind: 'Plan' })}>Assign planning</button>}>Ask a manager to break down the project.</Empty> :
        tab === 'Board' ? <div className="board">
          {counts.map((list, i) => <section key={i}>
            <h3>{['Backlog', 'Queued', 'In progress', 'Review', 'Done'][i]} <small>{list.length}</small></h3>
            {list.map(t => <TaskRow key={t.id} t={t} card />)}
          </section>)}
        </div> :
          tab === 'Calendar' ? <Calendar tasks={tasks} /> : tab === 'Timeline' ? <article>
            {timeline.map(t => <div key={t.id}>
              <TaskRow t={t} />
              <div className="track">
                <i style={{ left: (t.time - start) / (end - start) * 98 + '%', width: Math.max(1, ((Date.parse(t.due) || t.time + 86400000) - t.time) / (end - start) * 98) + '%' }} />
              </div>
            </div>)}
          </article> : <article>{tasks.map(t => <TaskRow key={t.id} t={t} />)}</article>}</>
}
export function Approvals() {
  const { c, owner, act } = useApp()
  const list = c.tasks.filter(t => ['Approval', 'Review', 'Failed'].includes(t.status))
  return <><Heading title="Approvals" desc="Inspect every request before allowing a run or an external action." />
    {c.requests.slice().reverse().map(r => <article className="stack" key={r.id}>
      <h2>{r.tool} · {r.status}</h2>
      <p>{c.agents.find(a => a.id === r.agent)?.name} · {c.tasks.find(t => t.id === r.task)?.name}</p>
      <pre>{JSON.stringify(r.args, null, 2)}</pre>
      {r.output && <pre>{r.output}</pre>}
      {owner && r.status === 'Pending' && <div className="row">
        <button className="red" onClick={() => act('approveTool', false, r.id)}>Reject</button>
        <button onClick={() => confirm('Execute exactly these arguments on the configured tool? This may have external effects.') && act('approveTool', true, r.id)}>Approve once</button>
      </div>}
    </article>)}
    {list.map(t => <TaskRow key={t.id} t={t} />)}{!list.length && !c.requests.length && <Empty title="No requests pending" />}</>
}
function Website({ f }: { f: Doc }) {
  const { c, act, open } = useApp(), [source, set] = useState(''), [view, tab] = useState('Preview'), [scripts, allow] = useState(false), [error, err] = useState('')
  const path = url('file', c.id) + '&id=' + f.id
  useEffect(() => {
    fetch(path).then(r => { if (!r.ok) throw Error('File unavailable'); return r.text() }).then(set).catch(e => err(e.message))
  }, [path])
  function download() {
    const zip = zipSync({ 'index.html': new TextEncoder().encode(source) })
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([new Uint8Array(zip)])); a.download = 'website.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return <div className="stack">
    <div className="row between wrap">
      <Tabs items={['Preview', 'Source', 'Checks']} value={view} set={tab} />
      <button onClick={download} disabled={!source}><Download />ZIP</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {view === 'Source' ? <><textarea className="source" value={source} onChange={e => set(e.target.value)} /><button onClick={async () => open('Website', await act('file', source, f.project))}>Save new version</button></> : view === 'Checks' ? f.checks?.tests.map(t => <div className="line" key={t.name}>
      {t.pass ? <Check className="green" /> : <X className="red" />}
      {t.name}
    </div>) : <><label className="check">
      <input type="checkbox" checked={scripts} onChange={() => allow(!scripts)} />
      Enable JavaScript for this saved version · trusted code only</label><iframe key={String(scripts)} title="Website preview" sandbox={scripts ? 'allow-scripts' : ''} src={url('preview', c.id) + '&id=' + f.id + (scripts ? '&scripts=yes' : '')} /></>}
    <small>Saved {when(f.time)} · Static checks cover document structure and script syntax.</small>
  </div>
}
export function ProjectEdit({ m }: { m: Modal }) {
  const { c, act, close, open, go } = useApp()
  const p = c.projects.find(x => x.id === m.id), t = c.tasks.find(x => x.id === m.id)
  const [members, set] = useState(p?.members || []), [after, depend] = useState<string[]>([]), [kind, choose] = useState(m.extra?.kind || 'Work')
  if (m.name === 'Website') return <Website f={c.files.find(f => f.id === m.id)!} />
  if (m.name === 'New task' && p) {
    const needs: Record<string, string> = { Plan: 'delegate', Website: 'write', QA: 'test' }
    const candidates = c.agents.filter(a => p.members.includes(a.id) && (!needs[kind] || a.tools.includes(needs[kind])))
    const tasks = c.tasks.filter(t => t.project === p.id)
    return <Form label="Create task" submit={async d => {
      const id = await act('task', { ...d, after, scheduled: d.scheduled ? Date.parse(d.scheduled) : 0, project: p.id });
      if (d.run || d.scheduled) await act('run', null, id);
      close();
      go('Projects', p.id)
    }}>
      <Field label="Task name" name="name" required value={m.extra?.name} />
      <Field label="Instructions" name="description" type="area" value={kind === 'Plan' ? p.brief : ''} />
      <div className="grid two">
        <Select name="kind" label="Deliverable" options={['Work', 'Plan', 'Website', 'QA']} value={kind} onChange={choose} />
        <Select key={kind} name="agent" label="Assign to" required options={candidates} value={m.extra?.agent} />
      </div>
      {!candidates.length && <p>Add a project member with {needs[kind] || 'appropriate'} permission.</p>}
      <div className="grid two">
        <Select label="Priority" name="priority" value="Medium" options={['Low', 'Medium', 'High', 'Urgent']} />
        <Field type="date" label="Deadline" name="due" value={p.due} />
      </div>
      <Select label="Parent task" name="parent" empty="None" options={tasks} />
      <Multi label="Depends on" options={tasks} value={after} set={depend} />
      <Field type="datetime-local" name="scheduled" label="Schedule run · optional" />
      <label className="check">
        <input name="run" type="checkbox" defaultChecked />
        Queue for execution</label>
    </Form>
  }
  if (t) {
    const agent = c.agents.find(a => a.id === t.agent), job = c.jobs.findLast(j => j.task === t.id), f = c.files.findLast(f => f.task === t.id && f.checks)
    const run = async (op: string, data?: any, id = t.id) => { await act(op, data, id); close() }
    return <div className="stack">
      <h2>{t.name}</h2>
      <div className="row wrap"><Tag s={t.status} />{agent?.name} · {t.kind} · {t.priority} {t.due}</div>
      <p>{t.description}</p>
      {t.after.length > 0 && <p>Depends on {c.tasks.filter(x => t.after.includes(x.id)).map(t => t.name).join(', ')}</p>}
      {t.scheduled > 0 && <small>Scheduled {when(t.scheduled)}</small>}
      {job?.error && <p role="alert">{job.error}</p>}
      {t.result && <pre>{t.result}</pre>}
      {t.checks?.tests.map(x => <small key={x.name}>{x.pass ? '✓' : '×'} {x.name}</small>)}
      {f && <button onClick={() => open('Website', f.id)}>Inspect website</button>}
      {job?.status === 'Approval' && <div className="row">
        <button onClick={() => run('decision', false, job.id)}>Reject</button>
        <button onClick={() => run('decision', true, job.id)}>Allow run</button>
      </div>}
      {['Review', 'Failed', 'Done', 'Stopped', 'Backlog'].includes(t.status) && <div className="row wrap">
        <button onClick={() => run('run')}><Play />Run task</button>
        {t.result && <button onClick={() => { const d = prompt('What should change?'); if (d) run('revise', d) }}>Request changes</button>}
        {t.status === 'Review' && <button className="primary" onClick={() => run('approve')}>Approve task</button>}
      </div>}
      {c.tasks.filter(x => x.parent === t.id).map(t => <TaskRow t={t} key={t.id} />)}
    </div>
  }
  return <Form label={p ? 'Save project' : 'Create project'} submit={async d => { const id = await act('project', { ...d, members }, p?.id); go('Projects', id) }}>
    <Field label="Project name" name="name" required value={p?.name} />
    <Field label="Brief" name="brief" type="area" required value={p?.brief} />
    <Field label="Deadline" type="date" name="due" value={p?.due} />
    {c.teams.map(t => <button type="button" key={t.id} onClick={() => set([...new Set([...members, ...t.members])])}>Add {t.name}
    </button>)}
    <Multi label="Project members" options={c.agents} value={members} set={set} />
  </Form>
}
