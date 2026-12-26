import { useEffect, useState, useRef } from 'react'
import { AudioLines, Mic, MicOff, Paperclip, Send, Volume2, VolumeX, PhoneOff, CircleDot, Hand, Hash, MessagesSquare, Plus, Trash2, X, CornerDownRight, Square, ArrowLeft } from 'lucide-react'
import { useApp, Add, Avatar, Heading, Empty, Form, Field, Select, Multi, members, when, url, SearchBox, type Modal, type Room, type Agent } from './ui'

export function RoomEdit({ m }: { m: Modal }) {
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
  const { page, c, go, open, selected } = useApp(), meet = page === 'Meetings'
  const rooms = c.rooms.filter(r => (r.kind === 'meeting') === meet).reverse()
  const r = rooms.find(r => r.id === selected) || rooms[0]
  const add = () => open(meet ? 'New meeting' : 'New conversation')
  return <><Heading title={page} desc={meet ? 'Voice calls, agendas and minutes' : 'Channels, groups and direct messages'}>
    <Add onClick={add}>{meet ? 'New meeting' : 'New conversation'}</Add>
  </Heading>
    {!r ? <Empty title="Bring the team together">Start a call or schedule one for later.</Empty> : <div className="chatlayout">
      <article className="channels">
        {rooms.map(x => <button key={x.id} className={x === r ? 'on' : ''} onClick={() => go(page, x.id)}>
          {meet ? <AudioLines /> : x.kind === 'channel' ? <Hash /> : <MessagesSquare />}
          <div>
            {x.name}
            <small>{meet ? x.ended ? 'Ended' : x.started ? 'Live' : when(x.scheduled) : x.dept || x.kind}</small>
          </div>
        </button>)}
      </article>
      <Chat key={r.id} r={r} />
    </div>}</>
}
async function upload(c: string, room: string, file: Blob, name: string, days = 0) {
  const query = new URLSearchParams({ room, name, ...(days ? { record: 'yes', consent: 'yes', days: String(days) } : {}) })
  const res = await fetch(url('upload', c) + '&' + query, { method: 'POST', headers: { 'X-Nexora': '1' }, body: file })
  const data = await res.json(); if (!res.ok) throw Error(data.error)
  return data.id
}
function Chat({ r }: { r: Room }) {
  const { c, act, go, open, deltas, refresh } = useApp(), meet = r.kind === 'meeting', live = meet && !!r.started && !r.ended
  const people = members(c, r), msgs = c.messages.filter(m => m.room === r.id), jobs = c.jobs.filter(j => j.room === r.id), pending = jobs.filter(j => ['Queued', 'Running'].includes(j.status))
  const [q, search] = useState(''), [text, type] = useState(''), [thread, reply] = useState(''), [file, attach] = useState<File>(), [busy, wait] = useState(false), [error, err] = useState('')
  const [voice, talk] = useState(live), [speaking, speak] = useState(''), [mic, listen] = useState(false), [recording, record] = useState(false)
  const recognition = useRef<any>(null), recorder = useRef<MediaRecorder | null>(null), end = useRef<HTMLDivElement>(null)
  const seen = useRef(new Set(msgs.map(m => m.id))), fileInput = useRef<HTMLInputElement>(null)
  const control = (mode: string, agent?: string) => act('meeting', { mode, agent }, r.id)
  function silence() { window.speechSynthesis?.cancel(); speak('') }
  function interrupt() { silence(); if (pending.length) control('interrupt') }
  function stopRec() { if (recorder.current?.state === 'recording') recorder.current.stop() }
  function stopMic() { recognition.current?.abort(); listen(false) }
  useEffect(() => () => { stopMic(); silence(); stopRec() }, [])
  useEffect(() => { if (!live) { stopMic(); silence(); stopRec() } }, [live])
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
  const eligible = people.filter(a => a.active && !r.muted.includes(a.id))
  async function send(content: string, spoken = false) {
    if (!content.trim() && !file) return
    wait(true); err('')
    try {
      const tagged = eligible.filter(a => content.toLowerCase().includes('@' + a.name.toLowerCase()))
      const topic = new Set(content.toLowerCase().split(/\W+/).filter(w => w.length > 3))
      const relevance = (a: Agent) => (a.role + ' ' + a.skills + ' ' + a.responsibilities).toLowerCase().split(/\W+/).filter(w => topic.has(w)).length
      const targets = tagged.length ? tagged : r.kind === 'channel' ? [] : eligible.sort((a, b) => relevance(b) - relevance(a))
      if (meet) silence()
      const attachment = file && !spoken ? await upload(c.id, r.id, file, file.name) : ''
      await act('message', { room: r.id, thread, text: content, file: attachment, targets: targets.map(a => a.id) })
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
    if (!sessionStorage.speechConsent && !confirm('Your browser may send audio to its speech recognition service. Continue?')) return
    sessionStorage.speechConsent = '1'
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
  async function toggleRecording(full = false) {
    if (recording) { stopRec(); return }
    const days = Number(prompt((full ? 'Record your microphone and the audio shared by this meeting tab. Select this tab with audio enabled.' : 'Record your microphone only.') + ' Confirm everyone consents. Retain for how many days (1–90)?', '7'))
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
  const manager = people.find(a => a.tools.includes('delegate') && a.active)
  const filtered = msgs.filter(m => q ? (m.author + ' ' + m.text).toLowerCase().includes(q.toLowerCase()) : thread ? m.id === thread || m.thread === thread : !m.thread)
  return <article className="chat">
    <div className="row between wrap">
      <h2>{r.name}</h2>
      <SearchBox value={q} set={search} placeholder="Search history" />
    </div>
    {meet && <div className="meeting">
      <div className="row between">
        <strong>
          {r.ended ? 'Ended ' + when(r.ended) : r.started ? 'Live session' : 'Scheduled ' + when(r.scheduled)}
        </strong>
        <small>{people.length} participants</small>
      </div>
      {r.agenda && <p>{r.agenda}</p>}
      {!live && !r.ended && <button onClick={() => control('start')}>Start now</button>}
      {live && <><div className="tiles">
        {people.map(a => <div key={a.id} className={'tile ' + (speaking === a.id ? 'speaking' : '')}>
          <Avatar a={a} size={48} />
          <strong>{a.name}</strong>
          <small>
            {r.muted.includes(a.id) ? 'Muted' : speaking === a.id ? 'Speaking' : pending.some(j => j.agent === a.id && j.status === 'Running') ? 'Thinking…' : a.role}
          </small>
          <div>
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
          <button className="icon" title="Toggle voices" onClick={() => { silence(); talk(!voice) }}>
            {voice ? <Volume2 /> : <VolumeX />}
          </button>
          <button title="Interrupt" className="icon" onClick={interrupt}><Hand /></button>
          {!recording && navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function' && <button title="Record tab audio and microphone" onClick={() => toggleRecording(true)}>
            <CircleDot />
            Record tab</button>}
          <button title={recording ? "Stop recording" : "Record microphone only"} className={'icon ' + (recording ? 'red' : '')} onClick={() => toggleRecording()}>
            {recording ? <Square /> : <CircleDot />}
          </button>
          <button className="danger" onClick={() => { stopRec(); silence(); control('end') }}>
            <PhoneOff />
            End</button>
        </div></>}
      {r.project && manager && !!msgs.length && <button onClick={async () => {
        if (confirm('Share this meeting brief with all project members and let ' + manager.name + ' delegate work?')) { await act('delegate', { agent: manager.id, share: true }, r.id); go('Projects', r.project) }
      }}>Delegate with {manager.name}
      </button>}
      {c.recordings.filter(x => x.room === r.id).map(x => <div key={x.id} className="row">
        <a href={url('file', c.id) + '&id=' + x.id}>{x.name} · expires {when(x.expires)}</a>
        <button title="Delete" onClick={() => confirm('Delete recording?') && act('deleteRecording', null, x.id)}>
          <Trash2 />
        </button>
      </div>)}
    </div>}
    {thread && <button onClick={() => reply('')}><ArrowLeft />Conversation</button>}
    <div className="history">
      {!filtered.length && <p>
        {q ? 'No matches' : meet ? 'Your live transcript will appear here.' : 'Send a message or mention an employee with @name.'}
      </p>}
      {filtered.map(m => <div key={m.id} className="message">
        <Avatar a={people.find(a => a.id === m.agent)} name={m.author} size={32} />
        <div>
          <strong>{m.author}</strong> <small>{when(m.time)}</small>
          <p>{m.text}</p>
          {m.file && <a href={url('file', c.id) + '&id=' + m.file}>{c.files.find(f => f.id === m.file)?.name}</a>}
          {m.decisions?.map((d, i) => <p key={i}>✓ {d}</p>)}
          {m.actions?.map((a, i) => r.project ? <button key={i} onClick={() => open('New task', r.project, a)}><Plus />{a.name}</button> : <p key={i}>{a.name}</p>)}
          {!meet && !thread && <button className="plain" onClick={() => { search(''); reply(m.thread || m.id) }}>
            <CornerDownRight />
            {msgs.filter(x => x.thread === m.id).length || 'Reply'}
          </button>}
        </div>
      </div>)}
      {pending.map(j => <p key={j.id}><b>{people.find(a => a.id === j.agent)?.name}</b> · {deltas[j.id] || j.status + '…'}</p>)}
      {jobs.filter(j => j.status === 'Failed' && j.time >= (msgs.at(-1)?.time || 0)).map(j => <p role="alert" key={j.id}>{people.find(a => a.id === j.agent)?.name} · {j.error}</p>)}
      <div ref={end} />
    </div>
    {error && <p role="alert">{error}</p>}
    {(!meet || live) && <div className="composer">
      <div className="row wrap">
        {eligible.map(a => <button key={a.id} onClick={() => type(text + '@' + a.name + ' ')}>@{a.name}</button>)}
        {file && <button onClick={() => attach(undefined)}>{file.name} <X /></button>}
      </div>
      <form onSubmit={e => { e.preventDefault(); send(text) }}>
        <input hidden type="file" ref={fileInput} onChange={e => attach(e.target.files?.[0])} />
        <button type="button" title="Attach file" className="icon" onClick={() => fileInput.current?.click()}>
          <Paperclip />
        </button>
        <textarea aria-label="Message" placeholder={r.kind === 'channel' ? 'Mention @name to request a response' : 'Write a message…'} rows={2} value={text} onChange={e => type(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) send(text) }
        }} />
        <button className="icon primary" title="Send" disabled={busy || (!file && !text.trim())}>
          <Send />
        </button>
      </form>
    </div>}
  </article>
}
