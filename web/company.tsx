import { useState } from 'react'
import { ArrowRight, AudioLines, Check, ChevronRight, MessageSquare, Trash2, Pencil, Clock, Users, FolderKanban, Activity as Pulse, ClipboardCheck, CalendarDays } from 'lucide-react'
import { tools, kinds, customProviderLabel } from '../shared/schema.mjs'
import { StartCall, useApp, usePageTab, Form, ConfirmButton, Portrait, ProviderIcon, Field, Multi, Select, Empty, Add, Heading, Tabs, Avatar, Tag, when, active, SearchBox, api, url, money, projectCover, type Agent, type Detail } from './ui'
import { roles } from './roles'

function Person({ a }: { a: Agent }) {
  const { c, open } = useApp()
  return <button className="person" onClick={() => open('Employee', a.id)}>
    <Avatar a={a} size={44} />
    <div><strong>{a.name}</strong><small>{a.role}</small></div>
    <Tag s={active(c, a)} />
  </button>
}
function Activity({ limit = 8 }: { limit?: number }) {
  const { c } = useApp()
  return <div className="rows">
    {c.audit.slice(0, limit).map(x => <div className="line" key={x.seq}>
      <Clock />
      <div><strong>{x.event[0].toUpperCase() + x.event.slice(1)}</strong><small>{x.actor} {x.detail && ' · ' + x.detail}</small></div>
      <small>{when(x.time)}</small>
    </div>)}
  </div>
}
export function Office() {
  const { c, go, open, user } = useApp(), [dept, filter] = useState('')
  const people = c.agents.filter(a => !dept || a.dept === dept)
  const meeting = c.rooms.filter(r => r.kind === 'meeting' && !r.ended)
  const steps = [['Connect a provider', c.providers.length, 'Providers'], ['Recruit employees', c.agents.length, 'Employees'], ['Create a project', c.projects.length, 'Projects'], ['Host a meeting', c.rooms.some(r => r.kind === 'meeting'), 'Meetings']] as const
  const setup = steps.filter(x => x[1]).length
  const stats = [
    ['Employees', c.agents.length, Users, 'Employees'],
    ['Open tasks', c.tasks.filter(t => t.status !== 'Done').length, FolderKanban, 'Projects'],
    ['Running jobs', c.jobs.filter(j => j.status === 'Running').length, Pulse, 'Analytics'],
    ['Awaiting review', c.tasks.filter(t => ['Review', 'Approval'].includes(t.status)).length, ClipboardCheck, 'Approvals']
  ] as const
  return <>
    <section className="office-view">
      <div className="row"><CalendarDays />{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
      <h1>Welcome, {user.name.split(' ')[0]}</h1>
      <p>{c.name}{c.objectives && ' · ' + c.objectives}</p>
      {c.role !== 'viewer' && <div className="row wrap">
        <Add onClick={() => open('Recruit employee')}>Recruit employee</Add>
        <button onClick={() => open('New meeting')}><AudioLines />New meeting</button>
      </div>}
    </section>
    <div className="metrics">
      {stats.map(([title, count, Icon, page]) => <button key={title} onClick={() => go(page)}>
        <span><Icon /></span><div><small>{title}</small><strong>{count}</strong></div><ChevronRight />
      </button>)}
    </div>
    {setup < steps.length && <article className="setup">
      <div className="row between"><h2>Set up your office</h2><small>{setup} of {steps.length} complete</small></div>
      <div className="setup-list">
        {steps.map(([title, done, page]) => <button key={page} className={done ? 'complete' : ''} onClick={() => go(page)}>
          <span>{done ? <Check /> : null}</span>{title}<ChevronRight />
        </button>)}
      </div>
    </article>}
    <div className={'grid two office-columns' + (c.audit.length < 5 ? ' quiet' : '')}>
      <div className="office-stack">
        <article>
          <div className="row between">
            <h2>On the floor</h2>
            <select aria-label="Department" value={dept} onChange={e => filter(e.target.value)}>
              <option value="">All departments</option>
              {c.departments.map(d => <option key={d}>{d}</option>)}
            </select>
          </div>
          {people.map(a => <div key={a.id}>
            <Person a={a} />
            {c.jobs.filter(j => j.agent === a.id && j.status === 'Running').map(j => <small key={j.id}>
              {c.tasks.find(t => t.id === j.task)?.name || c.rooms.find(r => r.id === j.room)?.name}
            </small>)}
          </div>)}
          {!people.length && (dept ? <p>No employees in this department.</p> : <div className="first-team">
            <div className="faces">{[0, 1, 2, 3].map(i => <Portrait key={i} index={i} />)}</div>
            <p>Choose a role for your first employee.</p>
            <button onClick={() => go('Employees')}>Browse roles <ArrowRight /></button>
          </div>)}
          <div className="meeting-summary">
            <div className="row between">
              <h3>Meeting rooms</h3>
              <button className="plain" onClick={() => go('Meetings')}>Meetings <ArrowRight /></button>
            </div>
            {meeting.map(r => <button key={r.id} className="step" onClick={() => go('Meetings', r.id)}>
              {r.name} · {r.started ? 'Live' : when(r.scheduled)}
              <ChevronRight />
            </button>)}
            {!meeting.length && <p>No active meetings</p>}
          </div>
        </article>
        <article className="office-projects">
          <div className="row between">
            <h2>Projects</h2>
            <button className="plain" onClick={() => go('Projects')}>All projects <ArrowRight /></button>
          </div>
          {c.projects.map((p, i) => {
            const tasks = c.tasks.filter(t => t.project === p.id)
            const complete = tasks.filter(t => t.status === 'Done').length
            return <button key={p.id} className="step project-link" onClick={() => go('Projects', p.id)}>
              <img alt="" src={projectCover(i)} />
              <div>
                <strong>{p.name}</strong>
                <small>{complete} of {tasks.length} tasks complete</small>
                <progress aria-label={p.name + ' tasks complete'} value={complete} max={tasks.length || 1} />
              </div>
              <ChevronRight />
            </button>
          })}
          {!c.projects.length && <div className="first-project">
            <img src="/workbench.webp" alt="" />
            {c.role === 'viewer' ? <p>No projects yet.</p> :
              <button onClick={() => open('New project')}>New project <ArrowRight /></button>}
          </div>}
        </article>
      </div>
      <article className="office-activity">
        <div className="row between">
          <h2>Recent activity</h2>
          <button className="plain" onClick={() => go('Analytics')}>View all <ArrowRight /></button>
        </div>
        <Activity limit={24} />
      </article>
    </div>
  </>
}
export function Employees() {
  const { c, open } = useApp(), [tab, set] = usePageTab('Directory')
  const [dept, filter] = useState('')
  function tree(manager: string): React.ReactNode {
    const people = c.agents.filter(a => a.manager === manager)
    return people.length ? <ul>{people.map(a => <li key={a.id}><Person a={a} />{tree(a.id)}</li>)}</ul> : null
  }
  return <><Heading title="Employees" desc={c.agents.length + ' employees · ' + c.departments.length + ' departments'}>
    <button onClick={() => open('New team')}>New team</button>
    <Add onClick={() => open('Recruit employee')}>Recruit employee</Add>
  </Heading>
    <div className="row wrap between">
      <Tabs items={['Directory', 'Org chart', 'Teams']} value={tab} set={set} />
      {tab === 'Directory' && !!c.agents.length && <select aria-label="Department" value={dept} onChange={e => filter(e.target.value)}>
        <option value="">All departments</option>
        {c.departments.map(d => <option key={d}>{d}</option>)}
      </select>}
    </div>
    {tab === 'Teams' ? <div className="grid two">
      {c.teams.map(t => <article key={t.id}>
        <button onClick={() => open('Edit team', t.id)}>{t.name}<Pencil /></button>
        {c.agents.filter(a => t.members.includes(a.id)).map(a => <Person a={a} key={a.id} />)}
      </article>)}
      {!c.teams.length && <Empty title="Create your first team" />}
    </div> : !c.agents.length ? <>
      <h2>Choose a starting role</h2>
      <div className="role-picker">{roles.slice(0, -1).map(([name, , skills], i) => <button key={name} onClick={() => open('Recruit employee', undefined, { template: name })}>
        <Portrait index={i} /><span><strong>{name}</strong><small>{skills}</small></span>
      </button>)}</div>
    </> : tab === 'Org chart' ? <article className="tree"><div><h3>{c.name}</h3>{tree('')}</div></article> : <div className="directory">
      {c.agents.filter(a => !dept || a.dept === dept).map(a => <button className="profile" key={a.id} onClick={() => open('Employee', a.id)}>
        <div className="row between"><span>{a.dept}</span><Tag s={active(c, a)} /></div>
        <Avatar a={a} size={86} />
        <strong>{a.name}</strong>
        <p>{a.role}</p>
        <small>{a.manager ? 'Reports to ' + c.agents.find(x => x.id === a.manager)?.name : 'Reports to you'}</small>
      </button>)}
      {dept && !c.agents.some(a => a.dept === dept) && <Empty title="No employees in this department" />}
    </div>}</>
}
export function Providers() {
  const { c, owner, open, act } = useApp(), [test, set] = useState<Record<string, string>>({})
  async function check(id: string) {
    const update = (s: string) => set(prev => ({ ...prev, [id]: s })); update('Connecting…')
    try {
      if (c.providers.find(p => p.id === id)?.kind === 'Custom') {
        await api(url('provider-test', c.id), { id })
        update('Connected · model replied')
      } else {
        const r = await api(url('models', c.id), { id })
        update('Connected · ' + r.models.length + ' models. Edit to choose one.')
      }
    } catch (e: any) { update(e.message) }
  }
  return <><Heading title="Providers" desc="Keys are encrypted on this host. Configure USD rates per million tokens.">
    {owner && <Add onClick={() => open('Connect provider')}>Connect provider</Add>}
  </Heading>
    <div className="grid two">
      {c.providers.map(p => <article className="stack" key={p.id}>
        <div className="row wrap"><ProviderIcon kind={p.kind} /><h2>{p.name}</h2><Tag s={p.kind === 'Custom' ? customProviderLabel : p.kind} /></div>
        <p>{p.model} · {p.hasKey ? 'Key saved' : 'Keyless'}</p>
        <small>Input {p.input ? money(p.input) : 'unpriced'} · Output {p.output ? money(p.output) : 'unpriced'}
        </small>
        {owner && <div className="row wrap">
          <button onClick={() => check(p.id)}>Test connection</button>
          <button onClick={() => open('Edit provider', p.id)}>Edit</button>
          <ConfirmButton className="icon red" title="Disconnect" question={'Delete ' + p.name + ' and its saved key?'} confirmLabel="Disconnect" action={() => act('disconnect', null, p.id)}>
            <Trash2 />
          </ConfirmButton>
        </div>}
        <small>{test[p.id]}</small>
      </article>)}
    </div>
    {!c.providers.length && <article className="provider-start">
      <h2>Connect your first model</h2>
      <div>{kinds.map(kind => <button key={kind} disabled={!owner} onClick={() => open('Connect provider', undefined, { kind })}>
        <ProviderIcon kind={kind} />{kind === 'Custom' ? customProviderLabel : kind}
      </button>)}</div>
    </article>}
    <article>
      <h2>Registered tools</h2>
      <p>Sandbox terminal · {c.config.terminal ? 'Enabled' : 'Disabled on host'}</p>
      {c.config.catalog.map(t => <p key={t.name}>{t.name} · {t.description}</p>)}
      {!c.config.catalog.length && <p>No external tools registered. Configure TOOLS_JSON on the host.</p>}
    </article></>
}
export function Settings() {
  const { c, owner, act, notify, open } = useApp()
  return <><Heading title="Company settings" desc="Workspace access and controls">
    <button onClick={() => open('Tutorial')}>Replay tutorial</button>
  </Heading>
    <div className="grid two">
      <article>
        <h2>Profile</h2>
        {owner ? <Form submit={async d => {
          await act('company', { ...d, departments: [...new Set(d.departments.split(',').map((s: string) => s.trim()).filter(Boolean))] });
          notify('Company saved')
        }}>
          <Field label="Company name" name="name" value={c.name} required />
          <Field label="Brand color" name="color" type="color" value={c.color} />
          <Field label="Objectives" name="objectives" type="area" value={c.objectives} />
          <Field label="Departments · comma separated" name="departments" value={c.departments.join(', ')} required />
          <Field label="Lifetime spending limit in USD · 0 for unlimited" name="limit" value={c.limit} type="number" min="0" step="any" />
        </Form> : <p>{c.name} · {c.objectives}</p>}
      </article>
      <article>
        <h2>Members</h2>
        <p>Members see all company content. Operators manage projects and agents. Viewers have read access.</p>
        {c.members.map(m => <div className="line" key={m.email}>
          <div>{m.name}<small>{m.email}</small></div>
          <Tag s={m.role} />
          {owner && m.role !== 'owner' && <ConfirmButton className="icon red" title="Remove access" question={'Revoke access for ' + m.email + '?'} confirmLabel="Remove access" action={() => act('removeMember', m)}>
            <Trash2 />
          </ConfirmButton>}
        </div>)}
        {owner && <Form label="Grant access" submit={async d => { await act('member', d); notify('Access updated') }}>
          <Field name="email" label="Registered email" type="email" required />
          <Select name="role" label="Permission" options={['viewer', 'operator']} />
        </Form>}
      </article>
    </div></>
}
export { Knowledge } from './knowledge'
export function Analytics() {
  const { c } = useApp(), done = c.tasks.filter(t => t.status === 'Done').length
  const maxUsage = c.agents.reduce((max, a) => Math.max(max, a.used), 1)
  return <><Heading title="Analytics" desc="Lifetime usage · Estimates exclude unpriced tokens. Reported totals cover only calls with provider charges." />
    <div className="grid four">
      {[['Tokens', c.usage.reduce((n, u) => n + u.input + u.output, 0).toLocaleString()], ['Estimated USD', money(c.usage.reduce((n, u) => n + u.estimate, 0))], ['Provider reported', c.usage.some(u => u.reported !== null) ? money(c.usage.reduce((n, u) => n + (u.reported || 0), 0)) : 'Unavailable'], ['Tasks complete', done + ' / ' + c.tasks.length]].map(([s, n]) => <article key={s}><small>{s}</small><h2>{n}</h2></article>)}
    </div>
    <p>Budget used {money(c.spent)} · Reserved {money(c.reserved)} · Limit {c.limit ? money(c.limit) : 'None'} · {c.jobs.filter(j => j.status === 'Failed').length} failed runs</p>
    <div className="grid two">
      <article>
        <h2>Employee workload</h2>
        {!c.agents.length && <p>Recruit employees to track their workloads here.</p>}
        {c.agents.map(a => <div key={a.id} className="line">
          <Avatar a={a} />
          <div>
            <strong>{a.name}</strong>
            <progress max={maxUsage} value={a.used} aria-label={a.name + ' token usage relative to the busiest employee'} />
            <small>
              {a.used} tokens · {c.tasks.filter(t => t.agent === a.id && t.status !== 'Done').length} open tasks</small>
          </div>
          <Tag s={active(c, a)} />
        </div>)}
        <h2>Model usage</h2>
        {!c.usage.length && <p>Usage appears after the first model request.</p>}
        {c.usage.slice(-80).reverse().map(u => <div className="line" key={u.id}>
          <div>
            {u.provider} · {u.model}
            <small>
              {u.input + u.output} tokens {u.estimatedTokens ? '(estimated)' : ''} {u.uncertain ? '· interrupted, reservation counted' : ''}
            </small>
          </div>
          <small>{money(u.reported ?? u.estimate)} {u.reported === null ? 'est.' : 'reported'}</small>
        </div>)}
        <h2>Run history</h2>
        {!c.jobs.length && <p>No runs yet.</p>}
        {c.jobs.slice(-80).reverse().map(j => <div className="line" key={j.id}>
          <div>
            {c.agents.find(a => a.id === j.agent)?.name} · {j.kind}
            <small>{j.error || when(j.time)}</small>
          </div>
          <Tag s={j.status} />
        </div>)}
      </article>
      <article className="audit-panel"><h2>Audit log</h2><Activity limit={300} /></article>
    </div></>
}
export function Edit({ m }: { m: Detail }) {
  const { c, act, close, open, go, notify } = useApp()
  const a = c.agents.find(a => a.id === m.id), p = c.providers.find(p => p.id === m.id), n = c.notes.find(n => n.id === m.id), t = c.teams.find(t => t.id === m.id)
  const [role, choose] = useState(a ? roles.find(r => r[0] === a.role) || roles.at(-1)! : roles.find(r => r[0] === m.extra?.template) || roles[0])
  const [allowed, allow] = useState<string[]>(a?.tools || role[3].split(' ')), [team, set] = useState(t?.members || [])
  const [provider, connect] = useState(a?.provider ?? c.providers[0]?.id ?? ''), [kind, select] = useState<string>(p?.kind || m.extra?.kind || 'OpenAI'), [models, load] = useState<string[]>([])
  const [checkingProvider, setCheckingProvider] = useState(false), [providerStatus, setProviderStatus] = useState('')
  const [scope, change] = useState<string>(n?.scope || 'company'), [body, write] = useState(n?.body || '')
  const [voices, voicesSet] = useState(() => window.speechSynthesis?.getVoices() || [])
  const save = async (op: string, d: any) => { await act(op, d, m.id); close(); notify('Saved') }
  if (m.name === 'Employee' && a) return <div className="stack">
    <div className="employee-role">
      <Avatar a={a} size={88} />
      <div><h2>{a.name}</h2><p>{a.role} · {a.dept}</p><Tag s={active(c, a)} /></div>
    </div>
    <p>{a.model} · {a.autonomy}</p>
    <p>{a.responsibilities || a.skills}</p>
    <small>{a.used} tokens · {a.tools.join(', ') || 'No tools'}</small>
    <div className="row wrap">
      <button className="primary" onClick={async () => go('Messages', await act('room', { kind: 'direct', members: [a.id], name: a.name, project: '', agenda: '', scheduled: 0, dept: '' }))}>
        <MessageSquare />
        Message</button>
      <StartCall name={'Call with ' + a.name} ids={[a.id]}><AudioLines />Call</StartCall>
      <button onClick={() => open('Edit employee', a.id)}>Edit</button>
    </div>
    <h3>Assigned work</h3>
    {!c.tasks.some(t => t.agent === a.id) && <p>No tasks assigned.</p>}
    {c.tasks.filter(t => t.agent === a.id).map(t => <button key={t.id} onClick={() => open('Task details', t.id)}>{t.name}<Tag s={t.status} /></button>)}
  </div>
  if (m.name.includes('employee')) return <Form label={a ? 'Save employee' : 'Recruit employee'} submit={d => save('agent', { ...d, tools: allowed, role: d.role || role[0] })}>
    <div className="employee-role">
      <Portrait index={roles.indexOf(role) % 9} />
      {a ? <h2>{a.name}</h2> : <Select label="Role template" name="template" value={role[0]} options={roles.map(r => r[0])} onChange={v => { const r = roles.find(x => x[0] === v)!; choose(r); allow(r[3].split(' ')) }} />}
    </div>
    <div className="grid two">
      <Field label="Name" name="name" value={a?.name} required />
      <Field label="Avatar · emoji or initials" name="avatar" maxLength={10} value={a?.avatar} />
    </div>
    <div className="grid two" key={role[0]}>
      <Field name="role" label="Designation" required value={a?.role || (role[0] === 'Custom' ? '' : role[0])} />
      <Select name="dept" label="Department" options={c.departments} value={a?.dept || role[1]} />
      <Select name="manager" label="Reports to" empty="You" options={c.agents.filter(x => x !== a)} value={a?.manager} />
      <Field name="personality" label="Personality" value={a?.personality || 'Thoughtful and concise'} />
      <Field name="skills" label="Skills" value={a?.skills || role[2]} />
      <Field name="responsibilities" label="Responsibilities" value={a?.responsibilities || role[2]} />
    </div>
    <Field type="area" label="System instructions" name="instructions" value={a?.instructions} />
    <h2>Model and autonomy</h2>
    <div className="grid two">
      <Select label="Provider" name="provider" options={c.providers} empty="Set up later" value={provider} onChange={connect} />
      <Field key={provider} name="model" label="Model ID" value={provider === a?.provider ? a?.model : c.providers.find(p => p.id === provider)?.model || 'unconfigured'} required />
      <Select label="Autonomy" name="autonomy" options={['Supervised', 'Review', 'Autonomous']} value={a?.autonomy || 'Review'} />
      <label>Voice
        <select name="voice" onFocus={() => voicesSet(window.speechSynthesis?.getVoices() || [])} defaultValue={a?.voice}>
          <option value="">Automatic</option>
          {voices.map((v, i) => <option key={i} value={v.voiceURI}>{v.name}</option>)}
        </select>
      </label>
    </div>
    <small>Supervised asks before delegated runs. Review asks before completion. Website sign-off always stays with you.</small>
    <h2>Permissions and limits</h2>
    <Multi label="Tool permissions" value={allowed} set={allow} options={tools} />
    <div className="grid two">
      {[['budget', 'Token budget · 0 unlimited', 0, 0], ['maxTokens', 'Output tokens / run', 4096, 256], ['timeout', 'Timeout in seconds', 120, 10], ['retries', 'Retries', 1, 0]].map(([k, l, d, min]) => <Field key={k} type="number" name={String(k)} label={String(l)} value={a?.[k as keyof Agent] ?? d} min={min} required />)}
    </div>
    <label className="check">
      <input name="active" type="checkbox" defaultChecked={a?.active ?? true} />
      Available for work</label>
  </Form>
  if (m.name.includes('provider')) {
    const defaults: Record<string, string> = {
      OpenAI: 'gpt-4.1-mini',
      Anthropic: 'claude-sonnet-4-5',
      'Google Gemini': 'gemini-2.5-flash',
      OpenRouter: 'openai/gpt-4.1-mini',
      Groq: 'llama-3.3-70b-versatile',
      DeepSeek: 'deepseek-chat',
      Ollama: 'llama3.2'
    }
    const isCustom = kind === 'Custom', alias = p?.endpoint
    async function probe(form: HTMLFormElement, test = false) {
      const data = new FormData(form)
      const model = String(data.get('model') || '').trim()
      if (test && !model) { setProviderStatus('Enter or discover a model ID first.'); return }
      const draft = isCustom ? { baseUrl: data.get('baseUrl') || '', endpoint: alias || data.get('endpoint') || '', key: data.get('key') || '' } : undefined
      setCheckingProvider(true)
      setProviderStatus(test ? 'Connecting…' : 'Discovering models…')
      if (!test) load([])
      try {
        const result = await api(url(test ? 'provider-test' : 'models', c.id), { id: p?.id, draft, model })
        if (!test) load(result.models)
        setProviderStatus(test ? 'Connected · model replied' : result.models.length
          ? result.models.length + ' models found. Choose one in Model ID.'
          : 'No models listed. Enter a model ID manually.')
      } catch (err: any) {
        setProviderStatus(err.message)
      } finally { setCheckingProvider(false) }
    }
    return <Form label={p ? 'Save connection' : 'Connect provider'} submit={d => save('provider', { ...d, kind, endpoint: alias || d.endpoint || '' })}>
      <div className="grid two">
        <div className="row provider-choice">
          <ProviderIcon kind={kind} />
          {p ? <strong>{isCustom ? customProviderLabel : kind}</strong> :
            <Select label="Provider" name="kind" options={kinds.map(id => ({ id, name: id === 'Custom' ? customProviderLabel : id }))} value={kind} onChange={v => { select(v); load([]); setProviderStatus('') }} />}
        </div>
        <Field key={kind} name="name" label="Connection name" required value={p?.name || kind} />
      </div>
      {isCustom && !alias && <div className={!p && c.config.endpoints.length ? 'grid two' : ''}>
        <Field name="baseUrl" label="Base URL" type="url" maxLength={2048} value={p?.baseUrl} placeholder="https://provider.example/v1" required={Boolean(p || !c.config.endpoints.length)} />
        {!p && c.config.endpoints.length > 0 && <Select name="endpoint" label="Host endpoint" options={c.config.endpoints} empty="Use Base URL" />}
      </div>}
      {isCustom && alias && <small>Host endpoint · {alias}</small>}
      <div className="stack" key={kind}>
        <Field label={p?.hasKey ? 'API key · leave blank to keep' : 'API key'} name="key" type="password" autoComplete="new-password" required={!p && !['Custom', 'Ollama'].includes(kind)} />
        <Field name="model" label="Default model ID" value={p?.model || defaults[kind]} required maxLength={120} list="models" />
        <datalist id="models">{models.map(x => <option key={x}>{x}</option>)}</datalist>
        {(p || isCustom) && <div className="row wrap">
          <button type="button" disabled={checkingProvider} onClick={e => probe(e.currentTarget.form!)}>{isCustom ? 'Discover models' : 'Load model list'}</button>
          {isCustom && <button type="button" disabled={checkingProvider} onClick={e => probe(e.currentTarget.form!, true)}>Test connection</button>}
          {isCustom && <small>Tests send a short prompt to the model.</small>}
        </div>}
        {providerStatus && <small role="status">{providerStatus}</small>}
      </div>
      <p>USD per million tokens. Zero means unpriced. Use separate connections for different rates.</p>
      <div className="grid two">
        <Field name="input" label="Input rate" type="number" step="any" min="0" value={p?.input || 0} />
        <Field name="output" label="Output rate" type="number" min="0" step="any" value={p?.output || 0} />
      </div>
    </Form>
  }
  if (m.name.includes('team')) return <Form submit={d => save('team', { ...d, members: team })}>
    <Field label="Team name" name="name" required value={t?.name} />
    <Multi label="Members" options={c.agents} value={team} set={set} />
  </Form>
  const targets = scope === 'agent' ? c.agents : scope === 'project' ? c.projects : c.departments
  return <Form submit={d => save('note', { ...d, target: d.target || '' })}>
    <Field label="Title" name="name" required value={n?.name} />
    <Select name="scope" label="Agent visibility" value={scope} options={['company', 'department', 'agent', 'project']} onChange={change} />
    {scope !== 'company' && <Select key={scope} label="Visible to" name="target" options={targets} value={n?.target} required />}
    <label>Import text
      <input type="file" accept=".txt,.md,.csv,.json" onChange={async e => {
        const f = e.target.files?.[0];
        if (f && f.size <= 100000) write(await f.text()); else notify('Choose a document under 100 KB')
      }} />
    </label>
    <label>Content
      <textarea name="body" required rows={8} value={body} onChange={e => write(e.target.value)} />
    </label>
  </Form>
}
