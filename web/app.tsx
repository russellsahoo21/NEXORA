import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Building2, Users, Kanban, MessageSquare, AudioLines, BookOpen, CheckCheck, ChartNoAxesCombined, KeyRound, Settings as Cog, Search, ChevronsUpDown, Sun, Moon, Menu, ArrowLeft, X, Pause, Play, OctagonX, LogOut, Bell } from 'lucide-react'
import { AuthPage, AccountPage } from './landing'
import { Ctx, Brand, Form, Field, api, url, Avatar, SearchBox, useApp, type Session, type Detail, type Page, type State, type Context } from './ui'
import { Office, Employees, Settings, Providers, Knowledge, Analytics, Edit } from './company'
import { Projects, Approvals, ProjectEdit } from './projects'
import { Conversations, RoomEdit } from './rooms'
import { Tutorial, tutorialKey } from './tutorial'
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
const details = {
  Tutorial: null, Companies: null, Search: null, Notifications: null, 'New project': null, 'Edit project': 'projects',
  'New task': 'projects', 'Task details': 'tasks', Website: 'files', 'New meeting': null,
  'New conversation': null, 'New team': null, 'Edit team': 'teams', 'Recruit employee': null,
  'Edit employee': 'agents', Employee: 'agents', 'New memory': null, 'Edit memory': 'notes',
  'Connect provider': null, 'Edit provider': 'providers'
} as const
const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-')
function currentRoute(): { page: Page, selected: string, detail?: Detail } {
  const [path, query] = location.hash.slice(2).split('?')
  const [section, view] = path.split('/')
  const page = (Object.keys(pages) as Page[]).find(p => slug(p) === section) || 'Office'
  const name = (Object.keys(details) as (keyof typeof details)[]).find(d => slug(d) === view)
  const params = new URLSearchParams(query)
  const selected = params.get('selected') || ''
  if (!name) return { page, selected }
  const id = details[name] ? params.get('id') || undefined : undefined
  return { page, selected, detail: { name, id, extra: history.state?.extra } }
}

const legacyPages: Record<string, string> = {
  '#team': 'ai-team', '#workflow': 'how-it-works', '#providers': 'providers',
  '#faq': 'faq', '#/sign-in': 'sign-in', '#/sign-up': 'sign-up'
}
function Root() {
  const [s, set] = useState<Session>(), [id, pick] = useState(localStorage.company || ''), [error, err] = useState('')
  async function load(next?: string) {
    try {
      const data: Session = await api('/api/session');
      const auth = ['/sign-in.html', '/sign-up.html'].includes(location.pathname)
      if (!data.user && !auth) {
        location.replace('/' + (legacyPages[location.hash] || 'home') + '.html')
        return
      }
      if (data.user && auth) history.replaceState(null, '', '/')
      if (next) history.replaceState(null, '', '#/office')
      if (data.user && data.companies.length && (!location.hash || location.hash === '#/office') && !localStorage.getItem(tutorialKey(data.user.id))) {
        history.replaceState(null, '', '#/office/tutorial')
      }
      set(data);
      pick(data.companies.find(x => x.id === (next || id))?.id || data.companies[0]?.id || '');
      err('')
    } catch (e: any) { err(e.message) }
  }
  useEffect(() => { load() }, [])
  async function create(name: string) { const { id } = await api('/api/companies', { name }); await load(id) }
  async function logout() { await api('/api/logout', {}); localStorage.removeItem('company'); history.replaceState(null, '', location.pathname); location.reload() }
  if (error) return <div className="center"><p>{error}</p><button onClick={() => load()}>Retry</button></div>
  if (!s) return <div className="skeleton" />
  if (!s.user) return <AuthPage invite={s.invite} reload={() => load()} />
  if (!id) return <AccountPage title={'Welcome, ' + s.user.name} description="Name your first workspace. You can change its name and branding anytime.">
    <Form label="Create company" submit={d => create(d.name)}>
      <Field label="Company name" name="name" required placeholder="Studio name" />
    </Form>
    <button className="plain" onClick={logout}>Sign out</button>
  </AccountPage>
  return <Workspace key={id} {...{ id, s, create, logout }} change={load} />
}
function Workspace({ s, id, create, logout, change }: { s: Session, id: string, create: Context['create'], logout: () => void, change: (id: string) => void }) {
  const [c, set] = useState<State>(), [route, setRoute] = useState(currentRoute), [drawer, toggle] = useState(false), [light, theme] = useState(localStorage.theme === 'light'), [notice, notify] = useState(''), [offline, flag] = useState(false), [deltas, stream] = useState<Record<string, string>>({})
  const timer = useRef<number>(0)
  const { page, selected, detail } = route
  const [stopping, setStopping] = useState(false)
  function navigate(next: Page, selectedId: string, view?: Detail, replace = false) {
    const params = new URLSearchParams()
    if (selectedId) params.set('selected', selectedId)
    if (view?.id) params.set('id', view.id)
    const path = '#/' + slug(next) + (view ? '/' + slug(view.name) : '') + (params.size ? '?' + params : '')
    const state = { extra: view?.extra, parent: !!view }
    if (replace || path === location.hash) history.replaceState(state, '', path)
    else history.pushState(state, '', path)
    setRoute(currentRoute())
  }
  function go(p: Page, i = '') { navigate(p, i, undefined, !!detail) }
  const open: Context['open'] = (name, i, extra) => navigate(page, selected, { name, id: i, extra })
  function close() {
    if (history.state?.parent) history.back()
    else go(page, selected)
  }
  useEffect(() => {
    const restore = () => setRoute(currentRoute())
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  useEffect(() => {
    toggle(false)
    setStopping(false)
    document.title = (detail?.name || page) + ' · NEXORA'
    window.scrollTo({ top: 0, behavior: 'instant' })
    const focus = detail?.name === 'Search' ? '.detail-page input[type=search]' : '.workspace'
    document.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
  }, [route])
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
    return () => { es.close(); clearTimeout(timer.current) }
  }, [id])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (detail?.name === 'Tutorial') return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (detail?.name !== 'Search') open('Search')
      }
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [route])
  useEffect(() => { const timer = setTimeout(() => notify(''), 4200); return () => clearTimeout(timer) }, [notice])
  if (!c) return offline ? <div className="center">
    <p>{notice || 'Connection lost'}</p>
    <button onClick={() => location.reload()}>Reconnect</button>
  </div> : <div className="skeleton" />
  const owner = c.role === 'owner', user = s.user!, readonly = c.role === 'viewer'
  if (detail?.name === 'Tutorial') return <div className={light ? 'app light tour-shell' : 'app tour-shell'}>
    <Tutorial workspace={c} replay={page === 'Settings'} finish={target => {
      localStorage.setItem(tutorialKey(user.id), 'seen')
      if (target === 'Settings' && history.state?.parent) close()
      else go(target)
    }} />
  </div>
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
      <aside className={drawer ? 'shown' : ''}>
        <div className="row between">
          <a className="workspace-home" href="/home.html" aria-label="NEXORA home"><Brand /></a>
          <button className="icon mobile" aria-label="Close navigation" onClick={() => toggle(false)}><X /></button>
        </div>
        <button className="switch" onClick={() => open('Companies')}>
          <span className="logo">{c.name[0]}</span>
          <strong>{c.name}</strong>
          <ChevronsUpDown />
        </button>
        <nav className="side-links" aria-label="Workspace">
        {groups.map((g, k) => <div className="navgroup" key={k}>
          <small>{['Workspace', 'Oversight', 'Manage'][k]}</small>
          {(g as Page[]).map(p => {
            const Icon = pages[p];
            return <button key={p} aria-current={p === page ? 'page' : undefined} className={p === page ? 'on' : ''} onClick={() => go(p)}>
              <Icon />
              {p}
              {p === 'Approvals' && count > 0 && <b>{count}</b>}
            </button>
          })}
        </div>)}
        </nav>
        <div className="account">
          <Avatar name={user.name} size={32} />
          <div><strong>{user.name}</strong><small>{c.role}</small></div>
          <button className="icon" title="Sign out" onClick={logout}><LogOut /></button>
        </div>
      </aside>
      <div className={drawer ? "shell browsing" : "shell"}>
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
            <button title="Emergency stop" className="icon red" aria-expanded={stopping} onClick={() => setStopping(!stopping)}>
              <OctagonX />
            </button></>}
        </header>
        {owner && stopping && <div className="banner row wrap">
          Cancel queued and running jobs and scheduled meetings?
          <button onClick={() => setStopping(false)}>Cancel</button>
          <button className="danger" onClick={async () => { await act('control', 'stop'); setStopping(false) }}>Stop all work</button>
        </div>}
        {notice && <div className="notice" role="status">{notice}<button className="icon" aria-label="Dismiss" onClick={() => notify('')}><X /></button></div>}
        {offline && <button className="banner" onClick={refresh}>Connection interrupted · Retry</button>}
        {c.paused && <div className="banner">Company paused · No new jobs will start</div>}
        {readonly && <div className="banner">Viewer access · Changes require an operator</div>}
        <main className="workspace" tabIndex={-1}>
          {!detail ? <View key={page + selected} /> : <div className={'detail-page' + (detail.name === 'Website' ? ' full' : '')} key={detail.name + detail.id}>
            <button className="plain back" onClick={close}><ArrowLeft />Back</button>
            <h1>{detail.name}</h1>
            <article className="detail-content">
              {detail.name === 'Companies' ? <div className="stack">
                {s.companies.map(x => <button key={x.id} onClick={() => { change(x.id); go('Office') }}>
                  {x.id === id ? c.name : x.name} · {x.role}
                </button>)}
                <Form label="Create company" submit={d => create(d.name)}>
                  <Field name="name" label="New company" required />
                </Form>
              </div> : <DetailView detail={detail} />}
            </article>
          </div>}
        </main>
      </div>
    </div>
  </Ctx.Provider>
}
function DetailView({ detail }: { detail: Detail }) {
  const { c } = useApp()
  const collection = details[detail.name as keyof typeof details]
  const records = collection && c[collection]
  if (records && !records.some(r => r.id === detail.id)) return <p>This item is no longer available.</p>
  if (detail.name === 'Search' || detail.name === 'Notifications') return <Palette alerts={detail.name === 'Notifications'} />
  if (['New project', 'Edit project', 'New task', 'Task details', 'Website'].includes(detail.name)) return <ProjectEdit m={detail} />
  if (detail.name === 'New meeting' || detail.name === 'New conversation') return <RoomEdit m={detail} />
  return <Edit m={detail} />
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
