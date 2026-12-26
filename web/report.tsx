import { useMemo } from 'react'
import { zipSync } from 'fflate'
import { Download } from 'lucide-react'
import { staticPreview } from '../shared/deliverable.mjs'
import { ConfirmButton, useApp } from './ui'

export function downloadSite(source: string) {
  const zip = zipSync({ 'index.html': new TextEncoder().encode(source) })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([new Uint8Array(zip)]))
  a.download = 'website.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export function Draft({ source, project }: { source: string, project: string }) {
  const { act, open } = useApp()
  const preview = useMemo(() => staticPreview(source), [source])
  return <div className="stack draft">
    <div className="row between wrap">
      <h2>Website draft</h2>
      <button onClick={() => downloadSite(source)}><Download />Download ZIP</button>
    </div>
    <iframe title="Website draft" sandbox="" srcDoc={preview} />
    <div className="row wrap">
      <ConfirmButton className="primary" question="Make this the current website? Older versions stay in Files. The new version needs a fresh QA review."
        confirmLabel="Save version" action={async () => open('Website', await act('file', source, project))}>
        Save as website
      </ConfirmButton>
      <small>Static preview. Save to test trusted JavaScript in the sandbox.</small>
    </div>
  </div>
}

// Render text and common Markdown without injecting model HTML into the app.
export function Report({ text }: { text: string }) {
  return <div className="prose">{text.split(/^```/m).map((block, i) => {
    if (i % 2) {
      const [language, ...lines] = block.split('\n')
      return <details key={i}><summary>{language || 'Code'}</summary><pre>{lines.join('\n')}</pre></details>
    }
    return block.split('\n').map((line, j) => {
      if (!line.trim()) return null
      const content = line.replace(/^#{1,6}\s+/, '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, k) =>
        part.startsWith('**') ? <strong key={k}>{part.slice(2, -2)}</strong> : part.startsWith('`') ? <code key={k}>{part.slice(1, -1)}</code> : part)
      const key = i + '-' + j
      return /^#+\s/.test(line) ? <h3 key={key}>{content}</h3> : <p key={key}>{content}</p>
    })
  })}</div>
}
