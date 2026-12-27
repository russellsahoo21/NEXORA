import { createContext, useContext, useState, type ReactNode, type FormEvent } from 'react'
import { roles } from './roles'
import { Plus, ArrowRight, LoaderCircle, Inbox, Check, Search } from 'lucide-react'
import type { z } from 'zod'
import type * as schema from '../shared/schema.mjs'
type Row = { id: string, time: number }
export type Agent = Row & z.infer<typeof schema.agent> & { used: number }
export type Provider = Row & z.infer<typeof schema.provider> & { hasKey: boolean }
export type Project = Row & z.infer<typeof schema.project> & { approved?: string }
export type Task = Row & z.infer<typeof schema.task> & { status: string, result?: string, feedback?: string, file?: string, checks?: Checks }
export type Note = Row & z.infer<typeof schema.note> & { task?: string, project?: string }
export type Room = Row & z.infer<typeof schema.room> & { started?: number, ended?: number, muted: string[], minutes?: string, plan?: string }
export type Msg = Row & z.infer<typeof schema.message> & { author: string, agent: string, plan?: string, user?: string, decisions?: string[], actions?: { name: string, agent: string }[] }
export type Job = Row & { kind: string, agent: string, task: string, room: string, status: string, error?: string, tries: number, at: number }
type Checks = { pass: boolean, tests: { name: string, pass: boolean }[] }
export type Doc = Row & { room?: string, name: string, project?: string, task?: string, artifact?: boolean, expires?: number, checks?: Checks, size: number }
export type User = { name: string, email: string, id: string }
export type Session = { user: User | null, companies: { id: string, name: string, role: string }[], invite: boolean }
export type State = Row & z.infer<typeof schema.company> & {
  revision: number, role: string, agents: Agent[], providers: Provider[], projects: Project[], rooms: Room[], messages: Msg[], tasks: Task[], notes: Note[], teams: (Row & z.infer<typeof schema.team>)[], audit: { seq: number, actor: string, event: string, detail: string, time: number }[], jobs: Job[], files: Doc[], recordings: Doc[], paused: boolean, spent: number, reserved: number,
  requests: (Row & { agent: string, task: string, status: string, tool: string, args: object, output?: string })[], members: { name: string, email: string, role: string }[], usage: (Row & { agent: string, provider: string, model: string, input: number, output: number, estimate: number, reported: number | null, uncertain: boolean, estimatedTokens: boolean })[],
  config: { endpoints: string[], catalog: { name: string, description: string }[], terminal: boolean, semantic: boolean }
}
export type Page = 'Office' | 'Employees' | 'Projects' | 'Messages' | 'Meetings' | 'Knowledge' | 'Approvals' | 'Analytics' | 'Providers' | 'Settings'
export type Detail = { name: string, id?: string, extra?: any }
export type Context = {
  c: State, user: User, owner: boolean, page: Page, selected: string, go: (p: Page, id?: string) => void, open: (name: string, id?: string, extra?: any) => void, close: () => void,
  act: (op: string, data?: any, id?: string) => Promise<string>, notify: (s: string) => void, refresh: () => Promise<void>, create: (name: string) => Promise<void>, deltas: Record<string, string>
}
export const Ctx = createContext<Context>(null!)
export const useApp = () => useContext(Ctx)
export function StartCall({ name, ids, project = '', agenda = '', children }: {
  name: string, ids: string[], project?: string, agenda?: string, children: ReactNode
}) {
  const { act, go } = useApp()
  const [starting, setStarting] = useState(false)
  return <button disabled={starting || !ids.length} onClick={async () => {
    setStarting(true)
    try {
      const id = await act('room', { kind: 'meeting', name: name.slice(0, 120), members: ids, project, agenda, scheduled: 0, dept: '' })
      go('Meetings', id)
    } catch { setStarting(false) }
  }}>{children}</button>
}
export const projectCover = (index: number) => ['/workbench.webp', '/loft.webp', '/studio.webp'][index % 3]
export const when = (n?: number) => n ? new Date(n).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
export const money = (n: number) => '$' + n.toFixed(4)
export const initials = (s: string) => s.split(' ').slice(0, 2).map(t => t[0]).join('').toUpperCase()
export const url = (path: string, cid: string) => '/api/' + path + '?company=' + cid
export async function api(path: string, data?: any) {
  const res = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Nexora': '1' }, body: JSON.stringify(data) })
  if (!res.headers.get('Content-Type')?.includes('application/json')) {
    if (res.status === 404) throw Error('NEXORA API route is unavailable. Check the deployment configuration.')
    throw Error('NEXORA server is unavailable. Retry in a moment.')
  }
  const json = await res.json()
  if (!res.ok) throw Error(json.error)
  return json
}
export const members = (c: State, r: Room) => c.agents.filter(a => r.kind === 'channel' ? (!r.dept || r.dept === a.dept) : r.members.includes(a.id))
export const active = (c: State, a: Agent) => !a.active ? 'Offline' : c.paused ? 'Paused' : c.jobs.some(j => j.agent === a.id && j.status === 'Running') ? 'Working' : !a.provider ? 'Unconnected' : 'Available'
export const latest = (c: State, id: string) => c.files.findLast(f => f.project === id && f.artifact && f.name === 'index.html')
export function Brand() { return <span className="brand"><img src="/logo.svg" alt="" />NEXORA</span> }
export function Portrait({ index }: { index: number }) {
  const position = (index % 3) * 50 + '% ' + Math.floor(index / 3) * 50 + '%'
  return <span className="portrait" aria-hidden="true" style={{ backgroundPosition: position }} />
}
export function ProviderIcon({ kind }: { kind: string }) {
  const name = kind === 'Google Gemini' ? 'gemini' : kind.toLowerCase()
  return <img className="provider-icon" src={name === 'custom' ? '/logo.svg' : '/' + name + '.svg'} alt="" />
}
export function Avatar({ a, name, size = 38 }: { a?: Agent, name?: string, size?: number }) {
  const label = a?.name || name || '?'
  const h = [262, 194, 335, 38, 147, 225][label.charCodeAt(0) % 6]
  if (a && !a.avatar) {
    const index = roles.findIndex(r => r[0] === a.role)
    return <span className="avatar" style={{ width: size, height: size }}>
      <Portrait index={index >= 0 && index < 9 ? index : label.charCodeAt(0) % 9} />
    </span>
  }
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * .38, background: `hsl(${h} 44% 32%)` }}>
    {a?.avatar || initials(label)}
  </span>
}
export function Tag({ s }: { s: string }) { return <span className={'tag ' + s.split(' ')[0]}>{s}</span> }
export function Empty({ title, children, action }: { title: string, children?: ReactNode, action?: ReactNode }) {
  return <div className="empty">
    <Inbox size={26} />
    <h3>{title}</h3>
    {children && <p>{children}</p>}
    {action}
  </div>
}
export function Heading({ title, desc, children }: { title: string, desc?: string, children?: ReactNode }) {
  return <header className="heading">
    <div><h1>{title}</h1><p>{desc}</p></div>
    <div className="row wrap">{children}</div>
  </header>
}
export function Add({ children, onClick }: { children: ReactNode, onClick: () => void }) { return <button className="primary" onClick={onClick}><Plus />{children}</button> }
export function usePageTab(initial: string) {
  const [tab, select] = useState<string>(history.state?.tab ?? initial)
  function setTab(value: string) {
    history.replaceState({ ...history.state, tab: value }, '')
    select(value)
  }
  return [tab, setTab] as const
}
export function Tabs({ items, value, set }: { items: string[], value: string, set: (v: any) => void }) {
  return <div className="tabs">
    {items.map(i => <button key={i} aria-pressed={value === i} className={value === i ? 'on' : ''} onClick={() => set(i)}>{i}</button>)}
  </div>
}
export function ConfirmButton({ question, action, confirmLabel, children, ...button }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  question: string, action: () => Promise<unknown>, confirmLabel: string
}) {
  const [asking, ask] = useState(false), [busy, wait] = useState(false)
  if (!asking) return <button type="button" {...button} onClick={() => ask(true)}>{children}</button>
  return <div className="confirmation" role="group" aria-label={question}>
    <p>{question}</p>
    <div className="row wrap">
      <button type="button" disabled={busy} autoFocus onClick={() => ask(false)}>Cancel</button>
      <button type="button" disabled={busy} className={button.className?.includes('red') ? 'danger' : 'primary'} onClick={async () => {
        wait(true)
        try { await action(); ask(false) }
        catch { /* Workspace actions display their own errors. */ }
        finally { wait(false) }
      }}>{confirmLabel}</button>
    </div>
  </div>
}
export function Form({ submit, label = 'Save changes', children }: { submit: (data: any) => Promise<any>, label?: string, children: ReactNode }) {
  const [error, set] = useState(''), [busy, wait] = useState(false)
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); wait(true); set('')
    const f = e.currentTarget, d: any = Object.fromEntries(new FormData(f))
    f.querySelectorAll<HTMLInputElement>('input[type=number]').forEach(i => d[i.name] = Number(i.value))
    f.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]').forEach(i => d[i.name] = i.checked)
    try { await submit(d) } catch (e: any) { set(e.message) } finally { wait(false) }
  }
  return <form onSubmit={handle}>
    {children}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} className="primary">
      {busy ? <LoaderCircle className="spin" /> : null}
      {label}
      <ArrowRight />
    </button>
  </form>
}
export function Field({ label, name, value = '', type = 'text', required = false, ...props }: { label: string, name: string, value?: any, type?: string, required?: boolean, [key: string]: any }) {
  const p = { name, required, defaultValue: value, ...props }
  return <label>{label}{type === 'area' ? <textarea {...p} /> : <input type={type} {...p} />}</label>
}
export type Options = (string | { id: string, name: string })[]
export function Select({ name, label, options, value, empty, onChange, required = false }: { name: string, label: string, options: Options, value?: string, empty?: string, onChange?: (v: string) => void, required?: boolean }) {
  return <label>
    {label}
    <select name={name} required={required} defaultValue={value} onChange={e => onChange?.(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(x => typeof x === 'string' ? <option key={x}>{x}</option> : <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  </label>
}
export function Multi({ label, options, value, set }: { label: string, options: Options, value: string[], set: (v: string[]) => void }) {
  return <fieldset>
    <legend>{label}</legend>
    <div className="row wrap">
      {options.map(x => {
        const { id, name } = typeof x === 'string' ? { id: x, name: x } : x
        return <button type="button" className={value.includes(id) ? 'chip on' : 'chip'} aria-pressed={value.includes(id)} key={id} onClick={() => set(value.includes(id) ? value.filter(k => k !== id) : [...value, id])}>
          {value.includes(id) && <Check />}
          {name}
        </button>
      })}
      {!options.length && <small>None available</small>}
    </div>
  </fieldset>
}
export function SearchBox({ value, set, placeholder = 'Search' }: { value: string, set: (s: string) => void, placeholder?: string }) {
  return <div className="search">
    <Search />
    <input type="search" aria-label={placeholder} value={value} onChange={e => set(e.target.value)} placeholder={placeholder} />
  </div>
}
