import { useState } from 'react'
import { ArrowRight, AudioLines, Check, ChevronRight, MessageSquare, Trash2, Pencil, Clock } from 'lucide-react'
import { tools, kinds, customProviderLabel } from '../shared/schema.mjs'
import { useApp, Form, Field, Multi, Select, Empty, Add, Heading, Tabs, Avatar, Tag, when, active, SearchBox, api, url, money, type Agent, type Modal } from './ui'

const roles = [
  ['Project manager', 'Leadership', 'Planning, delegation, delivery risks', 'delegate memory'],
  ['Developer', 'Engineering', 'Build and revise accessible, working software', 'write terminal memory'],
  ['UI/UX designer', 'Design', 'Interaction design, visual systems, user research', 'write memory'],
  ['QA tester', 'Quality', 'Check acceptance criteria, report reproducible issues', 'test memory'],
  ['CEO', 'Leadership', 'Strategy, priorities and resource allocation', 'delegate memory'],
  ['Researcher', 'Operations', 'Evidence gathering and synthesis', 'research write memory'],
  ['Marketing specialist', 'Operations', 'Campaign planning and copywriting', 'write memory'],
  ['Data analyst', 'Operations', 'Analyze data and communicate findings', 'write memory'],
  ['Business strategist', 'Leadership', 'Business models, competition and risk', 'write memory'],
  ['Custom', 'Operations', '', 'memory']
]
function Person({ a }: { a: Agent }) {
  const { c, open } = useApp()
  return <button className="person" onClick={() => open('Employee', a.id)}>
    <Avatar a={a} />
    <div><strong>{a.name}</strong><small>{a.role}</small></div>
    <Tag s={active(c, a)} />
  </button>
}
function Activity({ limit = 8 }: { limit?: number }) {
  const { c } = useApp()
  return <div className="rows">
    {c.audit.slice(0, limit).map(x => <div className="line" key={x.seq}>
      <Clock />
      <div><strong>{x.event}</strong><small>{x.actor} {x.detail && ' · ' + x.detail}</small></div>
      <small>{when(x.time)}</small>
    </div>)}
  </div>
}
export function Office() {
  const { c, go, open, user } = useApp(), [dept, filter] = useState('')
  const people = c.agents.filter(a => !dept || a.dept === dept)
  const meeting = c.rooms.filter(r => r.kind === 'meeting' && !r.ended)
  const steps = [['Connect a provider', c.providers.length, 'Providers'], ['Recruit employees', c.agents.length, 'Employees'], ['Create a project', c.projects.length, 'Projects'], ['Host a meeting', c.rooms.some(r => r.kind === 'meeting'), 'Meetings']] as const
  return <><Heading title={c.name} desc={c.objectives || 'Your virtual office'}>
    <button onClick={() => open('New meeting')}><AudioLines />New meeting</button>
    <Add onClick={() => open('Recruit employee')}>Recruit</Add>
  </Heading>
    <div className="office">
      <article className="scene">
        <img src="/office.webp" alt="Virtual office illustration" />
        {people.slice(0, 5).map((a, i) => <button className={'pin pin' + i} key={a.id} onClick={() => open('Employee', a.id)}>
          <i className={active(c, a)} />
          {a.name}
        </button>)}
      </article>
      <article className="stack">
        {steps.some(x => !x[1]) ? <><small>SETUP · {steps.filter(x => x[1]).length} OF 4</small><h2>Welcome, {user.name.split(' ')[0]}</h2>{steps.map(([s, done, p]) => <button key={s} className="step" onClick={() => go(p)}>
          {done ? <Check className="green" /> : <span />}
          {s}
          <ChevronRight />
        </button>)}</> : <><h2>Company pulse</h2>{[['Running', c.jobs.filter(j => j.status === 'Running').length, 'Analytics'], ['Open tasks', c.tasks.filter(t => t.status !== 'Done').length, 'Projects'], ['Awaiting review', c.tasks.filter(t => ['Review', 'Approval'].includes(t.status)).length, 'Approvals']].map(([n, k, p]) => <button key={n} className="step" onClick={() => go(p as any)}>{n}<b>{k}</b><ChevronRight /></button>)}</>}
      </article>
    </div>
    <div className="grid two">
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
        {!people.length && <Empty title="No employees here" action={<button onClick={() => open('Recruit employee')}>Recruit employee</button>} />}
        <h3>Meeting rooms</h3>
        {meeting.map(r => <button key={r.id} className="step" onClick={() => go('Meetings', r.id)}>
          {r.name} · {r.started ? 'Live' : when(r.scheduled)}
          <ChevronRight />
        </button>)}
        {!meeting.length && <p>No active meetings</p>}
      </article>
      <article><h2>Recent activity</h2><Activity /></article>
    </div>
    {c.projects.length > 0 && <article>
      <h2>Projects</h2>
      {c.projects.map(p => <button key={p.id} className="step" onClick={() => go('Projects', p.id)}>
        {p.name} · {c.tasks.filter(t => t.project === p.id && t.status === 'Done').length} / {c.tasks.filter(t => t.project === p.id).length} complete <ArrowRight />
      </button>)}
    </article>}</>
}
export function Employees() {
  const { c, open } = useApp(), [tab, set] = useState('Directory')
  function tree(manager: string): React.ReactNode {
    const people = c.agents.filter(a => a.manager === manager)
    return people.length ? <ul>{people.map(a => <li key={a.id}><Person a={a} />{tree(a.id)}</li>)}</ul> : null
  }
  return <><Heading title="Employees" desc={c.agents.length + ' employees · ' + c.departments.length + ' departments'}>
    <button onClick={() => open('New team')}>New team</button>
    <Add onClick={() => open('Recruit employee')}>Recruit employee</Add>
  </Heading>
    <Tabs items={['Directory', 'Org chart', 'Teams']} value={tab} set={set} />
    {tab === 'Teams' ? <div className="grid two">
      {c.teams.map(t => <article key={t.id}>
        <button onClick={() => open('Edit team', t.id)}>{t.name}<Pencil /></button>
        {c.agents.filter(a => t.members.includes(a.id)).map(a => <Person a={a} key={a.id} />)}
      </article>)}
      {!c.teams.length && <Empty title="Create your first team" />}
    </div> : !c.agents.length ? <Empty title="Who will you work with?" action={<Add onClick={() => open('Recruit employee')}>Recruit employee</Add>}>Choose a role or define your own.</Empty> : tab === 'Org chart' ? <article className="tree"><div><h3>{c.name}</h3>{tree('')}</div></article> : <div className="grid two">
      {c.departments.map(d => c.agents.some(a => a.dept === d) && <article key={d}>
        <h3>{d}</h3>
        {c.agents.filter(a => a.dept === d).map(a => <Person key={a.id} a={a} />)}
      </article>)}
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
        <div className="row between"><h2>{p.name}</h2><Tag s={p.kind === 'Custom' ? customProviderLabel : p.kind} /></div>
        <p>{p.model} · {p.hasKey ? 'Key saved' : 'Keyless'}</p>
        <small>Input {p.input ? money(p.input) : 'unpriced'} · Output {p.output ? money(p.output) : 'unpriced'}
        </small>
        {owner && <div className="row wrap">
          <button onClick={() => check(p.id)}>Test connection</button>
          <button onClick={() => open('Edit provider', p.id)}>Edit</button>
          <button className="icon red" title="Disconnect" onClick={() => confirm('Delete connection and key?') && act('disconnect', null, p.id)}>
            <Trash2 />
          </button>
        </div>}
        <small>{test[p.id]}</small>
      </article>)}
    </div>
    {!c.providers.length && <Empty title="Connect your first model">{kinds.join(' · ')}</Empty>}
    <article>
      <h2>Registered tools</h2>
      <p>Sandbox terminal · {c.config.terminal ? 'Enabled' : 'Disabled on host'}</p>
      {c.config.catalog.map(t => <p key={t.name}>{t.name} · {t.description}</p>)}
      {!c.config.catalog.length && <p>No external tools registered. Configure TOOLS_JSON on the host.</p>}
    </article></>
}
export function Settings() {
  const { c, owner, act, notify } = useApp()
  return <><Heading title="Company settings" desc="Workspace access and controls" />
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
          {owner && m.role !== 'owner' && <button className="icon" title="Remove access" onClick={() => confirm('Revoke access?') && act('removeMember', m)}>
            <Trash2 />
          </button>}
        </div>)}
        {owner && <Form label="Grant access" submit={async d => { await act('member', d); notify('Access updated') }}>
          <Field name="email" label="Registered email" type="email" required />
          <Select name="role" label="Permission" options={['viewer', 'operator']} />
        </Form>}
      </article>
    </div></>
}
export function Knowledge() {
  const { c, open, act } = useApp(), [q, set] = useState(''), [matches, results] = useState<string[]>()
  return <><Heading title="Knowledge" desc={'Shared documents and private employee memories · ' + (c.config.semantic ? 'Semantic + keyword retrieval' : 'Keyword retrieval')}>
    <Add onClick={() => open('New memory')}>New memory</Add>
  </Heading>
    <div className="row">
      <SearchBox value={q} set={s => { set(s); results(undefined) }} />
      <button onClick={async () => results((await api(url('search', c.id), { query: q })).map((x: any) => x.id))}>Find related</button>
    </div>
    <div className="grid two">
      {c.notes.filter(n => matches ? matches.includes(n.id) : (n.name + n.body).toLowerCase().includes(q.toLowerCase())).map(n => <article key={n.id}>
        <div className="row between">
          <Tag s={n.scope} />
          <small>{[...c.agents, ...c.projects].find(a => a.id === n.target)?.name || n.target}</small>
          <button className="icon" title="Edit" onClick={() => open('Edit memory', n.id)}><Pencil /></button>
          <button className="icon" title="Delete" onClick={() => confirm('Delete this memory?') && act('deleteNote', null, n.id)}>
            <Trash2 />
          </button>
        </div>
        <h3>{n.name}</h3>
        <p>{n.body.slice(0, 240)}</p>
      </article>)}
    </div>
    {!c.notes.length && <Empty title="Give your team context">Add notes or import text and Markdown documents.</Empty>}</>
}
export function Analytics() {
  const { c } = useApp(), done = c.tasks.filter(t => t.status === 'Done').length
  return <><Heading title="Analytics" desc="Lifetime usage · Estimates exclude unpriced tokens. Reported totals cover only calls with provider charges." />
    <div className="grid four">
      {[['Tokens', c.usage.reduce((n, u) => n + u.input + u.output, 0).toLocaleString()], ['Estimated USD', money(c.usage.reduce((n, u) => n + u.estimate, 0))], ['Provider reported', c.usage.some(u => u.reported !== null) ? money(c.usage.reduce((n, u) => n + (u.reported || 0), 0)) : 'Unavailable'], ['Tasks complete', done + ' / ' + c.tasks.length]].map(([s, n]) => <article key={s}><small>{s}</small><h2>{n}</h2></article>)}
    </div>
    <p>Budget used {money(c.spent)} · Reserved {money(c.reserved)} · Limit {c.limit ? money(c.limit) : 'None'} · {c.jobs.filter(j => j.status === 'Failed').length} failed runs</p>
    <div className="grid two">
      <article>
        <h2>Employee workload</h2>
        {c.agents.map(a => <div key={a.id} className="line">
          <Avatar a={a} />
          <div>
            <strong>{a.name}</strong>
            <small>
              {a.used} tokens · {c.tasks.filter(t => t.agent === a.id && t.status !== 'Done').length} open tasks</small>
          </div>
          <Tag s={active(c, a)} />
        </div>)}
        <h2>Model usage</h2>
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
        {c.jobs.slice(-80).reverse().map(j => <div className="line" key={j.id}>
          <div>
            {c.agents.find(a => a.id === j.agent)?.name} · {j.kind}
            <small>{j.error || when(j.time)}</small>
          </div>
          <Tag s={j.status} />
        </div>)}
      </article>
      <article><h2>Audit log</h2><Activity limit={300} /></article>
    </div></>
}
export function Edit({ m }: { m: Modal }) {
  const { c, act, close, open, go, notify } = useApp()
  const a = c.agents.find(a => a.id === m.id), p = c.providers.find(p => p.id === m.id), n = c.notes.find(n => n.id === m.id), t = c.teams.find(t => t.id === m.id)
  const [role, choose] = useState(a ? roles.find(r => r[0] === a.role) || roles.at(-1)! : roles[0])
  const [allowed, allow] = useState<string[]>(a?.tools || role[3].split(' ')), [team, set] = useState(t?.members || [])
  const [provider, connect] = useState(a?.provider ?? c.providers[0]?.id ?? ''), [kind, select] = useState(p?.kind || 'OpenAI'), [models, load] = useState<string[]>([])
  const [checkingProvider, setCheckingProvider] = useState(false), [providerStatus, setProviderStatus] = useState('')
  const [scope, change] = useState<string>(n?.scope || 'company'), [body, write] = useState(n?.body || '')
  const [voices, voicesSet] = useState(() => window.speechSynthesis?.getVoices() || [])
  const save = async (op: string, d: any) => { await act(op, d, m.id); close(); notify('Saved') }
  if (m.name === 'Employee' && a) return <div className="stack">
    <Person a={a} />
    <p>{a.dept} · {a.model} · {a.autonomy}</p>
    <p>{a.responsibilities || a.skills}</p>
    <small>{a.used} tokens · {a.tools.join(', ') || 'No tools'}</small>
    <div className="row wrap">
      <button className="primary" onClick={async () => go('Messages', await act('room', { kind: 'direct', members: [a.id], name: a.name, project: '', agenda: '', scheduled: 0, dept: '' }))}>
        <MessageSquare />
        Message</button>
      <button onClick={() => open('New meeting', undefined, { agent: a.id })}><AudioLines />Call</button>
      <button onClick={() => open('Edit employee', a.id)}>Edit</button>
    </div>
    <h3>Assigned work</h3>
    {c.tasks.filter(t => t.agent === a.id).map(t => <button key={t.id} onClick={() => open('Task details', t.id)}>{t.name}<Tag s={t.status} /></button>)}
  </div>
  if (m.name.includes('employee')) return <Form label={a ? 'Save employee' : 'Recruit employee'} submit={d => save('agent', { ...d, tools: allowed, role: d.role || role[0] })}>
    {!a && <Select label="Role template" name="template" options={roles.map(r => r[0])} onChange={v => { const r = roles.find(x => x[0] === v)!; choose(r); allow(r[3].split(' ')) }} />}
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
      {!p && <Select label="Provider" name="kind" options={kinds.map(id => ({ id, name: id === 'Custom' ? customProviderLabel : id }))} value={kind} onChange={v => { select(v); load([]); setProviderStatus('') }} />}
      {isCustom && !alias && <Field name="baseUrl" label="Base URL" type="url" maxLength={2048} value={p?.baseUrl} placeholder="https://provider.example/v1" required={Boolean(p || !c.config.endpoints.length)} />}
      {isCustom && !p && c.config.endpoints.length > 0 && <Select name="endpoint" label="Host endpoint" options={c.config.endpoints} empty="Use Base URL" />}
      {isCustom && alias && <small>Host endpoint · {alias}</small>}
      <div className="stack" key={kind}>
        <Field name="name" label="Connection name" required value={p?.name || kind} />
        <Field label={p?.hasKey ? 'API key · leave blank to keep' : 'API key'} name="key" type="password" autoComplete="new-password" required={!p && !['Custom', 'Ollama'].includes(kind)} />
        <Field name="model" label="Default model ID" value={p?.model || defaults[kind]} required maxLength={120} list="models" />
        <datalist id="models">{models.map(x => <option key={x}>{x}</option>)}</datalist>
        {(p || isCustom) && <div className="row wrap">
          <button type="button" disabled={checkingProvider} onClick={e => probe(e.currentTarget.form!)}>{isCustom ? 'Discover models' : 'Load model list'}</button>
          {isCustom && <button type="button" disabled={checkingProvider} onClick={e => probe(e.currentTarget.form!, true)}>Test connection</button>}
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
