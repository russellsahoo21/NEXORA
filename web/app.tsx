import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Building2, Users, Kanban, MessageSquare, AudioLines, BookOpen, CheckCheck, ChartNoAxesCombined, KeyRound, Settings as Cog, Search, ChevronsUpDown, Sun, Moon, Menu, Pause, Play, OctagonX, LogOut, Bell } from 'lucide-react'
import { Landing } from './landing'
import { Ctx, Brand, Dialog, Form, Field, api, url, Avatar, SearchBox, useApp, type Session, type Modal, type Page, type State, type Context } from './ui'
import { Office, Employees, Settings, Providers, Knowledge, Analytics, Edit } from './company'
import { Projects, Approvals, ProjectEdit } from './projects'
import { Conversations, RoomEdit } from './rooms'
import './styles.css'

const pages = {
  Office: Building2,
  Employees: Users,
  Projects: Kanban,
  Messages: MessageSquare,
  Meetings: AudioLines,
  Knowledge: BookOpen,
  Approvals: CheckCheck,
  Analytics: ChartNoAxesCombined,
  Providers: KeyRound,
  Settings: Cog
}
function Root() {
  const [s, set] = useState<Session>(), [id, pick] = useState(localStorage.company || ''), [error, err] = useState('')
  async function load(next?: string) {
    try {
      const data: Session = await api('/api/session');
      set(data);
      pick(data.companies.find(x => x.id === (next || id))?.id || data.companies[0]?.id || '');
      err('')
    } catch (e: any) { err(e.message) }
  }
  useEffect(() => { load() }, [])
  async function create(name: string) { const { id } = await api('/api/companies', { name }); await load(id) }
  async function logout() { await api('/api/logout', {}); localStorage.removeItem('company'); location.reload() }
  if (error) return <div className="center"><p>{error}</p><button onClick={() => load()}>Retry</button></div>
  if (!s) return <div className="skeleton" />
  if (!s.user) return <Landing invite={s.invite} reload={() => load()} />
  if (!id) return <div className="center onboard">
    <Brand />
    <article className="stack">
      <h1>Welcome, {s.user.name}</h1>
      <p>Create your first workspace. You can change its name and branding anytime.</p>
      <Form label="Create company" submit={d => create(d.name)}>
        <Field label="Company name" name="name" required placeholder="Studio name" />
      </Form>
      <button className="plain" onClick={logout}>Sign out</button>
    </article>
  </div>
  return <Workspace key={id} {...{ id, s, create, logout }} change={load} />
}
function Workspace({ s, id, create, logout, change }: { s: Session, id: string, create: Context['create'], logout: () => void, change: (id: string) => void }) {
  const [c, set] = useState<State>(), [page, jump] = useState<Page>('Office'), [selected, select] = useState(''), [modal, show] = useState<Modal>(), [drawer, toggle] = useState(false), [light, theme] = useState(localStorage.theme === 'light'), [notice, notify] = useState(''), [offline, flag] = useState(false), [deltas, stream] = useState<Record<string, string>>({})
  const timer = useRef<number>(0)
  function go(p: Page, i = '') { jump(p); select(i); toggle(false); show(undefined) }
  const open: Context['open'] = (name, i, extra) => { show({ name, id: i, extra }); toggle(false) }
  const close = () => show(undefined)
  async function refresh() {
    try {
      const data: State = await api(url('state', id))
      set(prev => prev && prev.revision > data.revision ? prev : data); flag(false)
      stream(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => data.jobs.some(j => j.id === k && j.status === 'Running'))))
    } catch (e: any) { flag(true); notify(e.message) }
  }
  async function act(op: string, data?: any, i?: string) {
    try { const r = await api(url('action', id), { op, id: i, data }); await refresh(); return r.id }
    catch (e: any) { notify(e.message); throw e }
  }
  useEffect(() => {
    localStorage.company = id
    const es = new EventSource(url('events', id))
    es.onerror = () => flag(true)
    es.addEventListener('sync', () => { clearTimeout(timer.current); timer.current = window.setTimeout(refresh, 90) })
    es.addEventListener('delta', e => { const d = JSON.parse(e.data); stream(p => ({ ...p, [d.id]: (p[d.id] || '') + d.delta })) })
    refresh()
    function keys(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open('Search') }
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', keys)
    return () => { es.close(); clearTimeout(timer.current); window.removeEventListener('keydown', keys) }
  }, [id])
  useEffect(() => { const timer = setTimeout(() => notify(''), 4200); return () => clearTimeout(timer) }, [notice])
  if (!c) return offline ? <div className="center">
    <p>{notice || 'Connection lost'}</p>
    <button onClick={() => location.reload()}>Reconnect</button>
  </div> : <div className="skeleton" />
  const owner = c.role === 'owner', user = s.user!, readonly = c.role === 'viewer'
  const count = c.tasks.filter(t => ['Review', 'Approval'].includes(t.status)).length
  const groups = [Object.keys(pages).slice(0, 6), Object.keys(pages).slice(6, 8), Object.keys(pages).slice(8)]
  const contents = {
    Office,
    Employees,
    Projects,
    Messages: Conversations,
    Meetings: Conversations,
    Knowledge,
    Approvals,
    Analytics,
    Providers,
    Settings
  }
  const View = contents[page]
  return <Ctx.Provider value={{ c, user, owner, page, selected, go, open, close, act, notify, refresh, create, deltas }}>
    <div className={'app' + (light ? ' light' : '')} style={{ '--brand': c.color } as React.CSSProperties}>
      {drawer && <button className="scrim" aria-label="Close navigation" onClick={() => toggle(false)} />}
      <aside className={drawer ? 'shown' : ''}>
        <Brand />
        <button className="switch" onClick={() => open('Companies')}>
          <span className="logo">{c.name[0]}</span>
          <strong>{c.name}</strong>
          <ChevronsUpDown />
        </button>
        {groups.map((g, k) => <div className="navgroup" key={k}>
          <small>{['Workspace', 'Oversight', 'Manage'][k]}</small>
          {(g as Page[]).map(p => {
            const Icon = pages[p];
            return <button key={p} className={p === page ? 'on' : ''} onClick={() => go(p)}>
              <Icon />
              {p}
              {p === 'Approvals' && count > 0 && <b>{count}</b>}
            </button>
          })}
        </div>)}
        <div className="account">
          <Avatar name={user.name} size={32} />
          <div><strong>{user.name}</strong><small>{c.role}</small></div>
          <button className="icon" title="Sign out" onClick={logout}><LogOut /></button>
        </div>
      </aside>
      <div className="shell">
        <header className="bar">
          <button className="icon mobile" aria-label="Menu" onClick={() => toggle(true)}><Menu /></button>
          <b>{page}</b>
          <button className="finder" onClick={() => open('Search')}>
            <Search />
            <span>Search workspace</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button className="icon" title="Notifications" onClick={() => open('Notifications')}>
            <Bell />
          </button>
          <button className="icon" title="Change theme" onClick={() => { theme(!light); localStorage.theme = light ? 'dark' : 'light' }}>
            {light ? <Moon /> : <Sun />}
          </button>
          {owner && <><button title={c.paused ? 'Resume' : 'Pause'} className="pause" onClick={() => act('control', c.paused ? 'resume' : 'pause')}>
            {c.paused ? <Play /> : <Pause />}
            <span>{c.paused ? 'Resume' : 'Pause'}</span>
          </button>
            <button title="Emergency stop" className="icon red" onClick={() => { if (confirm('Cancel queued and running jobs and scheduled meetings?')) act('control', 'stop') }}>
              <OctagonX />
            </button></>}
        </header>
        {offline && <button className="banner" onClick={refresh}>Connection interrupted · Retry</button>}
        {c.paused && <div className="banner">Company paused · No new jobs will start</div>}
        {readonly && <div className="banner">Viewer access · Changes require an operator</div>}
        <main className="workspace"><View key={page} /></main>
      </div>
      {modal && <Dialog key={modal.name + modal.id} title={modal.name} close={close} wide={['Website', 'Task details', 'Edit employee', 'Recruit employee'].includes(modal.name)}>
        {modal.name === 'Companies' ? <div className="stack">
          {s.companies.map(x => <button key={x.id} onClick={() => { change(x.id); close() }}>
            {x.id === id ? c.name : x.name} · {x.role}
          </button>)}
          <Form label="Create company" submit={async d => { await create(d.name); close() }}>
            <Field name="name" label="New company" required />
          </Form>
        </div> :
          ['Search', 'Notifications'].includes(modal.name) ? <Palette alerts={modal.name === 'Notifications'} /> :
            ['New project', 'Edit project', 'New task', 'Task details', 'Website'].includes(modal.name) ? <ProjectEdit m={modal} /> :
              ['New meeting', 'New conversation'].includes(modal.name) ? <RoomEdit m={modal} /> : <Edit m={modal} />}
      </Dialog>}
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  </Ctx.Provider>
}
function Palette({ alerts }: { alerts: boolean }) {
  const { go, c, open } = useApp(), [q, set] = useState('')
  const entries: [string, () => void][] = [
    ...c.tasks.filter(t => !alerts || ['Approval', 'Failed', 'Review'].includes(t.status)).map(t => [t.status + ' · ' + t.name, () => open('Task details', t.id)] as [string, () => void]),
    ...c.messages.slice().reverse().filter(m => !alerts || m.agent || m.text.includes('@')).map(m => [m.author + ' · ' + m.text, () => go(c.rooms.find(r => r.id === m.room)?.kind === 'meeting' ? 'Meetings' : 'Messages', m.room)] as [string, () => void])]
  if (!alerts) {
    for (const p of Object.keys(pages) as Page[]) entries.unshift([p, () => go(p)])
    for (const x of c.agents) entries.push([x.name + ' · ' + x.role, () => open('Employee', x.id)])
    for (const x of c.projects) entries.push([x.name, () => go('Projects', x.id)])
    for (const x of c.notes) entries.push([x.name + ' · ' + x.body, () => open('Edit memory', x.id)])
  }
  if (alerts) {
    for (const t of c.tasks) {
      if (t.status === 'Done') continue
      const blocked = t.after.map(i => c.tasks.find(d => d.id === i)).find(d => ['Failed', 'Stopped'].includes(d?.status || ''))
      if (blocked) entries.unshift([t.name + ' blocked by ' + blocked.name, () => open('Task details', t.id)])
      if (t.due && new Date(t.due + 'T23:59:59').getTime() < Date.now()) entries.unshift(['Overdue · ' + t.name, () => open('Task details', t.id)])
    }
    for (const a of c.agents) if (a.budget && a.used >= .8 * a.budget) entries.unshift(['Token budget at ' + Math.round(100 * a.used / a.budget) + '% · ' + a.name, () => open('Employee', a.id)])
  } else {
    for (const name of ['Recruit employee', 'New meeting', 'New project', 'New conversation', 'New memory']) entries.unshift([name, () => open(name)])
  }
  const filtered = entries.filter(([s]) => s.toLowerCase().includes(q.toLowerCase())).slice(0, 60)
  return <div className="stack">
    {!alerts && <SearchBox value={q} set={set} />}
    {filtered.map(([s, f], i) => <button key={i} className="result" onClick={f}>{s.slice(0, 100)}</button>)}
    {!filtered.length && <p>{alerts ? 'You’re all caught up.' : 'No matches.'}</p>}
  </div>
}
createRoot(document.getElementById('root')!).render(<Root />)
