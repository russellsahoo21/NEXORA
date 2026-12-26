import { speakers } from '../shared/speakers.mjs'
import { useEffect, useState, useRef } from 'react'
import { AudioLines, Mic, MicOff, Paperclip, Send, Volume2, VolumeX, PhoneOff, CircleDot, Hand, Hash, MessagesSquare, Plus, Trash2, X, CornerDownRight, Square, ArrowLeft } from 'lucide-react'
import { useApp, Add, ConfirmButton, Avatar, StartCall, Empty, Form, Field, Select, Multi, members, when, url, SearchBox, type Detail, type Room, type Agent } from './ui'

export function RoomEdit({ m }: { m: Detail }) {
  const { c, go, act } = useApp(), meet = m.name === 'New meeting'
  const [kind, set] = useState(meet ? 'meeting' : 'group'), [project, select] = useState(m.extra?.project || '')
  const p = c.projects.find(p => p.id === project)
  const [ids, pick] = useState<string[]>(m.extra?.agent ? [m.extra.agent] : p?.members || [])
  return <Form label={meet ? 'Create meeting' : 'Open conversation'} submit={async d => {
    const selected = kind === 'direct' ? [d.person] : kind === 'channel' ? [] : ids
    const name = d.name || c.agents.find(a => a.id === d.person)?.name
    const id = await act('room', {
      name,
      kind,
      members: selected,
      agenda: d.agenda || '',
      dept: d.dept || '',
      scheduled: d.scheduled ? Date.parse(d.scheduled) : 0,
      project
    })
    go(meet ? 'Meetings' : 'Messages', id)
  }}>
    {!meet && <Select name="kind" label="Conversation type" options={['group', 'direct', 'channel']} onChange={set} />}
    {kind !== 'direct' && <Field label={meet ? 'Meeting title' : 'Name'} name="name" value={m.extra?.agent ? 'Call with ' + c.agents.find(a => a.id === m.extra.agent)?.name : ''} required />}
    {meet && <><Select label="Project" name="project" options={c.projects} value={project} empty="No project" onChange={v => { select(v); pick(c.projects.find(p => p.id === v)?.members || []) }} />
      <Field name="agenda" label="Agenda" type="area" /><Field name="scheduled" type="datetime-local" label="Schedule · blank to start now" /><small>Scheduled meetings start one round at the scheduled time, even if you are offline.</small></>}
    {kind === 'direct' ? <Select label="Employee" name="person" required options={c.agents} /> : kind === 'channel' ? <Select name="dept" label="Department" empty="Company-wide" options={c.departments} /> : <Multi label="Participants" value={ids} set={pick} options={c.agents.filter(a => !p || p.members.includes(a.id))} />}
  </Form>
}
export function Conversations() {
  const { page, c, go, open, selected, act } = useApp(), meet = page === 'Meetings'
  const rooms = c.rooms.filter(r => (r.kind === 'meeting') === meet).reverse()
  const r = rooms.find(r => r.id === selected) || rooms.find(x => x.kind === 'channel') || rooms[0]
  const add = () => open(meet ? 'New meeting' : 'New conversation')
  const [query, filter] = useState('')
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  const contacts = c.agents.filter(a => a.active && matches(a.name) && !rooms.some(x => x.kind === 'direct' && !x.project && x.members[0] === a.id))
  const latest = new Map(c.messages.map(m => [m.room, m]))
  const visible = rooms.filter(x => matches(x.name))
  if (!meet) visible.sort((a, b) => (latest.get(b.id)?.time || b.time) - (latest.get(a.id)?.time || a.time))
  return <div className="chatlayout">
    <section className="inbox" aria-label={page}>
      <div className="inbox-head">
        <Add onClick={add}>{meet ? 'New meeting' : 'New conversation'}</Add>
        <SearchBox value={query} set={filter} placeholder={meet ? 'Find meetings' : 'Find chats or people'} />
      </div>
      <div className="channels">
        {(meet ? ['meeting'] : ['channel', 'group', 'direct']).map(kind => {
          const list = visible.filter(x => x.kind === kind)
          if (!list.length && !(kind === 'direct' && contacts.length)) return null
          return <section key={kind} className="room-group">
          {!meet && <h3>{kind === 'channel' ? 'Channels' : kind === 'group' ? 'Groups' : 'Direct messages'}</h3>}
          {list.map(x => {
          const person = x.kind === 'direct' && c.agents.find(a => a.id === x.members[0])
          const last = latest.get(x.id)
          return <button key={x.id} aria-current={x === r ? 'page' : undefined} className={x === r ? 'on' : ''} onClick={() => go(page, x.id)}>
            {person ? <Avatar a={person} size={32} /> : meet ? <AudioLines /> : x.kind === 'channel' ? <Hash /> : <MessagesSquare />}
            <div><strong>{person ? person.name : x.name}</strong>
              <small>{meet ? x.ended ? when(x.ended) : x.started ? 'Live' : when(x.scheduled) : last ? last.author + ' · ' + (last.text || 'Attachment') : person ? person.role : x.dept || (x.kind === 'channel' ? 'Channel' : 'Group')}</small>
            </div>
          </button>
        })}
        {kind === 'direct' && contacts.map(a => <button key={a.id} onClick={async () => go('Messages', await act('room', {
            kind: 'direct', members: [a.id], name: a.name, project: '', agenda: '', scheduled: 0, dept: ''
          }))}>
            <Avatar a={a} size={32} /><div><strong>{a.name}</strong><small>{a.role}</small></div>
          </button>)}
          </section>
        })}
        {!visible.length && (meet || !contacts.length) && <p>{query ? 'No matches' : 'Nothing here yet'}</p>}
      </div>
    </section>
    {r ? <Chat key={r.id} r={r} /> : <Empty title="Bring the team together">Start a call or schedule one for later.</Empty>}
  </div>
}
async function upload(c: string, room: string, file: Blob, name: string, days = 0) {
  const query = new URLSearchParams({ room, name, ...(days ? { record: 'yes', consent: 'yes', days: String(days) } : {}) })
  const res = await fetch(url('upload', c) + '&' + query, { method: 'POST', headers: { 'X-Nexora': '1' }, body: file })
  const data = await res.json(); if (!res.ok) throw Error(data.error)
  return data.id
}
function Assignment({ id }: { id: string }) {
  const { c, go, open } = useApp()
  const plan = c.tasks.find(t => t.id === id)
  if (!plan) return null
  const project = c.projects.find(p => p.id === plan.project)
  const tasks = c.tasks.filter(t => t.parent === id)
  return <div className="assignment">
    <div className="row wrap">
      <button onClick={() => go('Projects', plan.project)}>View board · {project?.name}</button>
      <button className="plain" onClick={() => open('Task details', id)}>Plan · {plan.status}</button>
    </div>
    {tasks.map(t => <button key={t.id} className="plain" onClick={() => open('Task details', t.id)}>
      {t.name} · {c.agents.find(a => a.id === t.agent)?.name} · {t.status}
    </button>)}
  </div>
}

function Assign({ agent, room, submit, sending = false }: {
  agent: Agent, room: Room, submit: (project: string) => Promise<void>, sending?: boolean
}) {
  const { c } = useApp()
  const options = c.projects.filter(p => (!room.project || p.id === room.project) && p.members.includes(agent.id))
  const [choice, choose] = useState(''), [busy, wait] = useState(false)
  const project = options.length === 1 ? options[0] : options.find(p => p.id === choice)
  if (!options.length) return <small>Add {agent.name} to a project to assign tasks.</small>
  return <div className="row wrap assignment-action">
    {options.length > 1 && <select aria-label="Task project" value={choice} onChange={e => choose(e.target.value)}>
      <option value="">Choose project</option>
      {options.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
    </select>}
    <button disabled={!project || busy} onClick={async () => {
      if (!project) return
      wait(true)
      try { await submit(project.id) } catch { /* act displays the error */ } finally { wait(false) }
    }}>{sending ? 'Send & assign' : 'Create tasks'}{project && ' · ' + project.name}</button>
    <small>{sending ? 'Shares this request with the project team.' : 'Chat only until assigned. Shares this reply with the project team.'}</small>
  </div>
}

function Chat({ r }: { r: Room }) {
  const { c, act, go, open, deltas, refresh } = useApp(), meet = r.kind === 'meeting', live = meet && !!r.started && !r.ended
  const people = members(c, r), msgs = c.messages.filter(m => m.room === r.id), jobs = c.jobs.filter(j => j.room === r.id), pending = jobs.filter(j => ['Queued', 'Running'].includes(j.status))
  const [q, search] = useState(''), [text, type] = useState(''), [thread, reply] = useState(''), [file, attach] = useState<File>(), [busy, wait] = useState(false), [error, err] = useState('')
  const [voice, talk] = useState(live), [speaking, speak] = useState(''), [mic, listen] = useState(false), [recording, record] = useState(false)
  const [consent, setConsent] = useState<'speech' | 'tab' | 'mic'>()
  const recognition = useRef<any>(null), recorder = useRef<MediaRecorder | null>(null), end = useRef<HTMLDivElement>(null)
  const seen = useRef(new Set(msgs.map(m => m.id))), fileInput = useRef<HTMLInputElement>(null)
  const control = (mode: string, agent?: string) => act('meeting', { mode, agent }, r.id)
  function silence() { window.speechSynthesis?.cancel(); speak('') }
  function interrupt() { silence(); if (pending.length) control('interrupt') }
  function stopRec() { if (recorder.current?.state === 'recording') recorder.current.stop() }
  function stopMic() { recognition.current?.abort(); listen(false) }
  useEffect(() => () => { stopMic(); silence(); stopRec() }, [])
  useEffect(() => { if (!live) { setConsent(undefined); stopMic(); silence(); stopRec() } }, [live])
  useEffect(() => {
    for (const m of msgs) {
      if (seen.current.has(m.id)) continue
      seen.current.add(m.id)
      if (!m.agent || !live || !voice || mic || !window.speechSynthesis || r.muted.includes(m.agent)) continue
      const u = new SpeechSynthesisUtterance(m.text.slice(0, 1800)), voices = speechSynthesis.getVoices()
      const preferred = voices.find(v => v.voiceURI === people.find(a => a.id === m.agent)?.voice)
      const pool = voices.filter(v => v.lang.startsWith('en'))
      u.voice = preferred || pool[people.findIndex(a => a.id === m.agent) % pool.length] || null
      u.onstart = () => speak(m.agent); u.onend = () => speak(''); u.onerror = () => speak('')
      speechSynthesis.speak(u)
    }
    if (!q) end.current?.scrollIntoView({ block: 'nearest' })
  }, [msgs.length, q, thread])
  const participants = people.map(a => ({ ...a, muted: r.muted.includes(a.id) }))
  const eligible = participants.filter(a => a.active && !a.muted)
  const [speaker, selectSpeaker] = useState('')
  const tiles = useRef<HTMLDivElement>(null)
  const recipients = (content: string): Agent[] => speakers(participants, content, r.kind, speaker)
  const addressed = recipients(text)
  const sole = addressed.length === 1 ? addressed[0] : undefined
  useEffect(() => {
    const row = tiles.current, chosen = row?.querySelector<HTMLElement>('.tile:has([aria-pressed=true])')
    if (!row || !chosen) return
    const box = row.getBoundingClientRect(), tile = chosen.getBoundingClientRect()
    if (tile.left < box.left || tile.right > box.right) row.scrollLeft += tile.left - box.left
  }, [sole?.id])
  async function send(content: string, spoken = false, assignTo?: string) {
    if (!content.trim() && !file) return
    wait(true); err('')
    try {
      const targets = recipients(content)
      if (meet && !targets.length) throw Error('Choose an available participant or use @all.')
      if (meet) silence()
      const attachment = file && !spoken ? await upload(c.id, r.id, file, file.name) : ''
      await act(assignTo ? 'assignChat' : 'message', { room: r.id, thread, text: content, file: attachment, targets: targets.map(a => a.id),
        ...(assignTo && { assign: { project: assignTo, share: true } }) })
      if (!spoken) { type(''); attach(undefined); if (fileInput.current) fileInput.current.value = '' }
    } catch (e: any) { err(e.message) } finally { wait(false) }
  }
  function toggleMic() {
    if (mic) { recognition.current?.stop(); return }
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!Speech) {
      err('Speech recognition is unavailable in this browser. Use text or a compatible browser.');
      return
    }
    if (!sessionStorage.speechConsent) { setConsent('speech'); return }
    interrupt()
    const rec = recognition.current = new Speech()
    rec.lang = navigator.language; rec.interimResults = true
    rec.onstart = () => { listen(true); err('') }
    rec.onerror = (e: any) => { err('Microphone · ' + e.error); listen(false) }
    rec.onend = () => listen(false)
    rec.onresult = (e: any) => {
      const result = e.results[0];
      type(result[0].transcript);
      if (result.isFinal) { listen(false); send(result[0].transcript, true); type('') }
    }
    rec.start()
  }
  async function startRecording(full: boolean, days: number) {
    setConsent(undefined)
    if (!Number.isInteger(days) || days < 1 || days > 90) return
    let stream: MediaStream | undefined, context: AudioContext | undefined
    const sources: MediaStream[] = []
    const release = () => {
      for (const s of sources) s.getTracks().forEach(t => t.stop());
      stream?.getTracks().forEach(t => t.stop());
      context?.close()
    }
    try {
      if (full) {
        const tab = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        sources.push(tab)
        if (!tab.getAudioTracks().length || tab.getVideoTracks()[0]?.getSettings().displaySurface !== 'browser') throw Error('Select this meeting tab and enable tab audio.')
        context = new AudioContext()
        const mix = context.createMediaStreamDestination()
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
        sources.push(mic)
        for (const s of sources) context.createMediaStreamSource(s).connect(mix)
        stream = mix.stream
        await context.resume()
        tab.getVideoTracks()[0].onended = stopRec
      } else stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = recorder.current = new MediaRecorder(stream), chunks: Blob[] = []
      let size = 0
      rec.ondataavailable = e => { chunks.push(e.data); size += e.data.size; if (size > 30000000) stopRec() }
      rec.onstop = async () => {
        release(); record(false)
        try {
          await upload(c.id, r.id, new Blob(chunks), (full ? 'tab-and-mic.' : 'microphone.') + (rec.mimeType.includes('mp4') ? 'm4a' : 'webm'), days);
          await refresh()
        } catch (e: any) { err(e.message) }
      }
      rec.start(1000); record(true)
    } catch (e: any) { release(); err(e.message || 'Recording unavailable. Check microphone permission.') }
  }
  const contact = r.kind === 'direct' ? people[0] : undefined
  const manager = eligible.find(a => a.tools.includes('delegate'))
  const [project, selectProject] = useState(r.project)
  const compatible = c.projects.filter(p => r.members.every(id => p.members.includes(id)))
  const [assigning, assign] = useState(false)
  async function delegate() {
    if (!manager || !project || assigning) return
    assign(true)
    try {
      await act('delegate', { agent: manager.id, project, share: true, end: true }, r.id)
      stopRec(); stopMic(); silence()
      go('Projects', project)
    } catch { assign(false) }
  }
  const filtered = msgs.filter(m => q ? (m.author + ' ' + m.text).toLowerCase().includes(q.toLowerCase()) : thread ? m.id === thread || m.thread === thread : !m.thread)
  return <article className="chat">
    <div className="row between wrap">
      <div className="row">
        <h2>{contact?.name || r.name}</h2>
        {!meet && eligible.length > 0 && <StartCall name={'Call with ' + r.name} ids={eligible.map(a => a.id)} project={r.project}><AudioLines />Call{eligible.length > 1 ? ' (' + eligible.length + ')' : ''}</StartCall>}
      </div>
      <SearchBox value={q} set={search} placeholder="Search history" />
    </div>
    {meet && <div className="meeting">
      <div className="row between">
        <strong className={live ? 'live-label' : ''}>
          {r.ended ? 'Ended ' + when(r.ended) : r.started ? 'Live session' : 'Scheduled ' + when(r.scheduled)}
        </strong>
        <small>{people.length} participants</small>
      </div>
      {r.agenda && (r.agenda.length > 110 ? <details><summary>Agenda</summary><p>{r.agenda}</p></details> : <p>{r.agenda}</p>)}
      {!live && !r.ended && <button onClick={() => control('start')}>Start now</button>}
      {live && <><div className="tiles" ref={tiles}>
        {people.map(a => <div key={a.id} className={'tile ' + (speaking === a.id ? 'speaking' : '')}>
          <button className="speaker" aria-pressed={addressed.some(x => x.id === a.id)}
            disabled={mic || !a.active || r.muted.includes(a.id)} title={'Speak to ' + a.name}
            onClick={() => selectSpeaker(a.id)}>
          <Avatar a={a} size={44} />
          <strong>{a.name}</strong>
          <small>
            {r.muted.includes(a.id) ? 'Muted' : speaking === a.id ? 'Speaking' : pending.some(j => j.agent === a.id && j.status === 'Running') ? 'Thinking…' : a.role}
          </small>
          </button>
          <div className="participant-actions">
            <button className="icon" title={r.muted.includes(a.id) ? 'Unmute' : 'Mute'} onClick={() => { silence(); control('mute', a.id) }}>
              {r.muted.includes(a.id) ? <MicOff /> : <Mic />}
            </button>
            <button className="icon" title="Remove participant" onClick={() => { silence(); control('remove', a.id) }}>
              <X />
            </button>
          </div>
        </div>)}
      </div>
        <div className="row controls wrap">
          <button title="Speak one turn" className={mic ? 'primary' : ''} onClick={toggleMic}>
            {mic ? <AudioLines /> : <Mic />}
            {mic ? 'Listening' : 'Speak'}
          </button>
          <button className="icon" aria-pressed={voice} title="Toggle voices" onClick={() => { silence(); talk(!voice) }}>
            {voice ? <Volume2 /> : <VolumeX />}
          </button>
          <button title="Interrupt" className="icon" onClick={interrupt}><Hand /></button>
          {!recording && navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function' && <button title="Record tab audio and microphone" onClick={() => setConsent('tab')}>
            <CircleDot />
            Record tab</button>}
          <button title={recording ? "Stop recording" : "Record microphone only"} className={'icon ' + (recording ? 'red' : '')} onClick={() => recording ? stopRec() : setConsent('mic')}>
            {recording ? <Square /> : <CircleDot />}
          </button>
          <button className="danger" onClick={() => { stopRec(); silence(); control('end') }}>
            <PhoneOff />
            End</button>
        </div>
        {consent === 'speech' && <div className="confirmation">
          <p>Your browser may send audio to its speech recognition service. Allow speech recognition for this session?</p>
          <div className="row wrap">
            <button onClick={() => setConsent(undefined)}>Cancel</button>
            <button className="primary" onClick={() => { sessionStorage.speechConsent = '1'; setConsent(undefined); toggleMic() }}>Allow and speak</button>
          </div>
        </div>}
        {(consent === 'tab' || consent === 'mic') && <div className="confirmation">
          <Form key={consent} label="Start recording" submit={d => startRecording(consent === 'tab', d.days)}>
            <p>{consent === 'tab' ? 'Record your microphone and the meeting tab. Select this tab and share its audio.' : 'Record only your microphone.'}</p>
            <Field name="days" label="Retention in days" type="number" min="1" max="90" value={7} required />
            <label className="check"><input type="checkbox" name="consent" required />Everyone consents to this recording.</label>
            <button type="button" onClick={() => setConsent(undefined)}>Cancel</button>
          </Form>
        </div>}
      </>}
      {c.recordings.filter(x => x.room === r.id).map(x => <div key={x.id} className="row">
        <a href={url('file', c.id) + '&id=' + x.id}>{x.name} · expires {when(x.expires)}</a>
        <ConfirmButton className="icon red" title="Delete" question="Delete this recording?" confirmLabel="Delete recording" action={() => act('deleteRecording', null, x.id)}>
          <Trash2 />
        </ConfirmButton>
      </div>)}
    </div>}
    {meet && <>
      {live && r.project && !manager && <small>{people.some(a => a.active && a.tools.includes('delegate')) ? 'Unmute the manager to assign tasks.' : 'Include a manager with delegation permission to assign tasks.'}</small>}
      {r.plan ? <button onClick={() => go('Projects', r.project)}>View project tasks</button> :
        manager && msgs.some(m => m.text.trim()) && compatible.length > 0 && <div className="handoff row wrap">
          {!r.project && <Select name="project" label="Assign work to" value={project} empty="Choose project" options={compatible} onChange={selectProject} />}
          {project && <>
            <small>{manager.name} will share the transcript with the project team and assign tasks.</small>
            <button className="primary" disabled={assigning || busy || recording} onClick={delegate}>{live ? 'End & assign tasks' : 'Assign tasks'}</button>
            {recording && <small>Stop recording before assigning tasks.</small>}
          </>}
        </div>}
    </>}
    {thread && <button onClick={() => reply('')}><ArrowLeft />Conversation</button>}
    <div className="history">
      {!filtered.length && !q && !thread && contact ? <div className="contact-intro">
        <Avatar a={contact} size={76} />
        <h2>{contact.name}</h2>
        <strong>{contact.role}</strong>
        <p>{contact.skills}</p>
        <button onClick={() => document.getElementById('message-input')?.focus()}>Message {contact.name}</button>
      </div> : !filtered.length && <p>
        {q ? 'No matches' : r.ended ? 'This meeting ended without a transcript.' : meet ? 'Your live transcript will appear here.' : 'Send a message or mention an employee with @name.'}
      </p>}
      {filtered.map(m => {
        const author = eligible.find(a => a.id === m.agent && a.tools.includes('delegate'))
        return <div key={m.id} className="message">
        <Avatar a={people.find(a => a.id === m.agent)} name={m.author} size={32} />
        <div>
          <strong>{m.author}</strong> <small>{when(m.time)}</small>
          <p>{m.text}</p>
          {m.plan ? <Assignment id={m.plan} /> : !meet && author && m.text && <Assign agent={author} room={r}
            submit={async project => { await act('planMessage', { project, share: true }, m.id) }} />}
          {m.file && <a href={url('file', c.id) + '&id=' + m.file}>{c.files.find(f => f.id === m.file)?.name}</a>}
          {m.decisions?.map((d, i) => <p key={i}>✓ {d}</p>)}
          {!r.plan && m.actions?.map((a, i) => r.project ? <button key={i} onClick={() => open('New task', r.project, a)}><Plus />{a.name}</button> : <p key={i}>{a.name}</p>)}
          {!meet && !thread && <button className="plain" onClick={() => { search(''); reply(m.thread || m.id) }}>
            <CornerDownRight />
            {msgs.filter(x => x.thread === m.id).length || 'Reply'}
          </button>}
        </div>
      </div>})}
      {pending.map(j => <p key={j.id}><b>{people.find(a => a.id === j.agent)?.name}</b> · {deltas[j.id] || j.status + '…'}</p>)}
      {jobs.filter(j => j.status === 'Failed' && j.time >= (msgs.at(-1)?.time || 0)).map(j => <p role="alert" key={j.id}>{people.find(a => a.id === j.agent)?.name} · {j.error}</p>)}
      <div ref={end} />
    </div>
    {error && <p role="alert">{error}</p>}
    {(!meet || live) && <div className="composer">
      <div className="row wrap">
        {meet && <small>{addressed.length ? 'Reply from ' + addressed.map(a => a.name).join(', ') : 'Select a participant above'}</small>}
        {!meet && r.kind !== 'direct' && eligible.map(a => <button key={a.id} onClick={() => { type(text + '@' + a.name + ' '); document.getElementById('message-input')?.focus() }}>@{a.name}</button>)}
        {file && <button onClick={() => attach(undefined)}>{file.name} <X /></button>}
      </div>
      {!meet && !busy && !file && text.trim() && sole?.tools.includes('delegate') &&
        <Assign key={sole.id} sending agent={sole} room={r} submit={project => send(text, false, project)} />}
      <form onSubmit={e => { e.preventDefault(); send(text) }}>
        <input hidden type="file" ref={fileInput} onChange={e => attach(e.target.files?.[0])} />
        <button type="button" title="Attach file" className="icon" onClick={() => fileInput.current?.click()}>
          <Paperclip />
        </button>
        <textarea id="message-input" aria-label="Message" placeholder={meet ? 'Message or @all' : r.kind === 'channel' ? 'Mention @name or @all for replies' : contact ? 'Message ' + contact.name : 'Write a message…'} rows={1} value={text} onChange={e => type(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) send(text) }
        }} />
        <button className="icon primary" title="Send" disabled={busy || (!file && !text.trim())}>
          <Send />
        </button>
      </form>
    </div>}
  </article>
}
