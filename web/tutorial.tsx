import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { Brand, type Page, type State } from './ui'

const steps = [
  {
    label: 'Connect', image: 'studio', title: 'Give your team an AI model',
    intro: 'NEXORA is an office for AI employees. Start by connecting the service they’ll use to think and respond.',
    actions: ['Open Providers and choose Connect provider.', 'Choose your service, enter its credentials and select a model. Use Test connection before saving.'],
    hint: 'Your provider may charge for tests, messages and task runs.'
  },
  {
    label: 'Recruit', image: 'crew', title: 'Choose your first team',
    intro: 'For a website, start with a project manager, a developer and a QA tester.',
    actions: ['In Employees, choose Recruit employee and pick a role.', 'Give each employee a name and a model. Keep delegation enabled for the manager so they can assign work.'],
    hint: 'Use Messages for direct conversations. Knowledge holds notes your employees can refer to.'
  },
  {
    label: 'Delegate', image: 'loft', title: 'Turn a brief into tasks',
    intro: 'Open Projects, choose New project and add your team. Describe what you want them to deliver.',
    actions: ['Let the manager assign tasks from your brief, or choose Meet now to discuss it first.', 'In a meeting, select a teammate to answer. Choose End & assign tasks to share the discussion with the project team.'],
    hint: 'In chat, use Send & assign to create work. Sending a normal message starts a conversation.'
  },
  {
    label: 'Review', image: 'workbench', title: 'See what your team built',
    intro: 'Open the project board to follow progress. Open a task to read its result or request changes.',
    actions: ['Check Approvals for work waiting for your decision. Use Run again only when you want another AI run.', 'For websites, open Preview. Find earlier versions in Files and have QA check the latest version before final approval.'],
    hint: 'You can replay this tutorial from Settings at any time.'
  }
]

export const tutorialKey = (id: string) => 'nexora.tutorial.' + id

export function Tutorial({ workspace, finish, replay }: { workspace: State, replay: boolean, finish: (page: Page) => void }) {
  const [index, select] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = steps[index], last = index === steps.length - 1
  const start = workspace.role === 'owner' && !workspace.providers.length
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [index])
  return <main className="tutorial">
    <header className="row between"><Brand /><button className="plain" onClick={() => finish(replay ? 'Settings' : 'Office')}>{replay ? 'Close tutorial' : 'Skip tutorial'}</button></header>
    <div className="tour-content">
      <nav aria-label="Tutorial steps">
        {steps.map((s, i) => <button key={s.label} aria-current={i === index ? 'step' : undefined} onClick={() => select(i)}>
          <span>{i < index ? <Check /> : i + 1}</span>{s.label}
        </button>)}
      </nav>
      <section>
        <img src={'/' + step.image + '.webp'} alt="" />
        <div className="tour-copy">
          <small>Getting started · {index + 1} of {steps.length}</small>
          <h1 ref={heading} tabIndex={-1}>{step.title}</h1>
          <p>{step.intro}</p>
          <ol>{step.actions.map(action => <li key={action}>{action}</li>)}</ol>
          <p className="tour-hint">{step.hint}</p>
          <div className="row wrap">
            {index > 0 && <button className="plain" onClick={() => select(index - 1)}><ArrowLeft />Back</button>}
            <button className="primary" onClick={() => last ? finish(replay ? 'Settings' : start ? 'Providers' : 'Office') : select(index + 1)}>
              {last ? replay ? 'Finish' : start ? 'Open providers' : 'Open office' : 'Next'}<ArrowRight />
            </button>
          </div>
        </div>
      </section>
    </div>
  </main>
}
