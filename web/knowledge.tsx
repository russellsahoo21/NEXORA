import { useState } from 'react'
import { BookOpen, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { Add, Avatar, ConfirmButton, Empty, Heading, SearchBox, Tabs, api, url, useApp, when, type Note } from './ui'
import { Report } from './report'

export function Knowledge() {
  const { c, open, act, notify } = useApp()
  const [q, set] = useState(''), [matches, results] = useState<string[]>(), [filter, select] = useState('All')
  const categories = { company: 'Company', department: 'Departments', project: 'Projects', agent: 'Employees' }
  const owner = (n: Note) => [...c.agents, ...c.projects].find(a => a.id === n.target)?.name || n.target || 'Company'
  const notes = c.notes.filter(n => (filter === 'All' || categories[n.scope] === filter) &&
    (matches ? matches.includes(n.id) : [n.name, n.body, owner(n)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))).reverse()
  return <><Heading title="Knowledge" desc="Notes your AI team uses for context. Open a task for its full result.">
    <Add onClick={() => open('New memory')}>New memory</Add>
  </Heading>
    <div className="row between wrap library-tools">
      <Tabs items={['All', ...Object.values(categories)]} value={filter} set={select} />
      <div className="row">
        <SearchBox value={q} placeholder="Search notes" set={s => { set(s); results(undefined) }} />
        <button disabled={!q.trim()} onClick={async () => {
          if (matches) return results(undefined)
          try { results((await api(url('search', c.id), { query: q })).map((x: Note) => x.id)) }
          catch (e: any) { notify(e.message) }
        }}>{matches ? 'Clear results' : 'Find related'}</button>
      </div>
    </div>
    {notes.length ? <article className="library">
      {notes.map(n => {
        const a = c.agents.find(x => x.id === n.target)
        const task = n.task ? c.tasks.find(t => t.id === n.task) : n.project && c.tasks.find(t =>
          t.name === n.name && t.agent === n.target && t.project === n.project && t.result?.startsWith(n.body))
        const excerpt = n.body.split('```')[0].replace(/[#*`_>]/g, '').replace(/\s+/g, ' ').trim()
        return <details key={n.id} name="notes">
          <summary>
            {a ? <Avatar a={a} size={36} /> : <BookOpen />}
            <span><strong>{n.name}</strong><small>{excerpt || 'Source code'}</small></span>
            <span>{owner(n)}<small>{when(n.time)}</small></span>
            <ChevronRight />
          </summary>
          <div className="note-body">
            <div className="row wrap">
              {task && <button onClick={() => open('Task details', task.id)}>View task result</button>}
              <button onClick={() => open('Edit memory', n.id)}><Pencil />Edit</button>
              <ConfirmButton className="plain red" question={'Delete ' + n.name + '?'} confirmLabel="Delete memory" action={() => act('deleteNote', null, n.id)}>
                <Trash2 />Delete
              </ConfirmButton>
            </div>
            <Report text={n.body} />
          </div>
        </details>
      })}
    </article> : <Empty title={c.notes.length ? 'No matching notes' : 'Give your team context'}>
      {c.notes.length ? 'Try a different search or category.' : 'Save a project brief, working preferences or a team reference.'}
    </Empty>}
  </>
}
