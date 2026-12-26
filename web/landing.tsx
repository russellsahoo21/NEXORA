import { useState } from 'react'
import { ArrowRight, AudioLines, Box, ChevronRight, CirclePlay, ClipboardCheck, Code2, Command, GitFork, KeyRound, Layers, Lock, Network, Sparkle } from 'lucide-react'
import { api, Brand, Dialog, Field, Form } from './ui'

const features = [
  [Network, 'Build your team', 'Choose roles, reporting lines, models and permissions for every employee.'],
  [AudioLines, 'Talk through the brief', 'Bring the team into a voice meeting. Turn the transcript into assigned work.'],
  [ClipboardCheck, 'Review what ships', 'Inspect the files, preview the website and check test results before you approve.']
] as const
const walkthrough = [
  ['Recruit a team', 'Connect your provider, then recruit a manager, a designer, a developer and a QA tester. Set their tools and budgets.'],
  ['Hold a kickoff', 'Create a project with those employees. Start a meeting, share your brief by voice or text and ask the manager to delegate.'],
  ['Review the work', 'Watch tasks move through the board. Check the website in an isolated preview, read QA results and sign off on the final version.']
]
export function Landing({ invite, reload }: { invite: boolean, reload: () => Promise<void> }) {
  const [modal, show] = useState(''), [step, setStep] = useState(0)
  const login = modal === 'Sign in', auth = () => show('Create account')
  return <div className="landing">
    <nav className="top">
      <Brand />
      <div className="navlinks">
        <a href="#platform">Platform</a>
        <button onClick={() => { setStep(0); show('How it works') }}>How it works</button>
        <a href="#providers">Providers</a>
        <button onClick={() => show('Self-host NEXORA')}>Self-host</button>
      </div>
      <div className="row">
        <button className="plain" onClick={() => show('Sign in')}>Sign in</button>
        <button className="primary" onClick={auth}>Get started <ArrowRight /></button>
      </div>
    </nav>
    <main>
      <section className="hero">
        <div className="pitch">
          <div className="eyebrow"><span />Open source <b>·</b> Self-hostable</div>
          <h1>Your AI<br /><em>company.</em></h1>
          <p>Build a team of AI agents, run voice meetings, and ship projects together. You stay in control.</p>
          <div className="row ctas">
            <button className="primary" onClick={auth}>Create your company <ArrowRight /></button>
            <button onClick={() => { setStep(0); show('How it works') }}><CirclePlay /> How it works</button>
          </div>
          <div className="fine"><KeyRound />Bring your own keys<span /> <Lock />Private by design</div>
        </div>
        <div className="diorama">
          <img src="/office.webp" fetchPriority="high" alt="Miniature office with AI teammates writing code and presenting in a meeting room" />
          <div className="float f1"><Code2 />Developer</div>
          <div className="float f2"><AudioLines />Team meeting</div>
          <div className="float f3"><Layers />Project manager</div>
        </div>
      </section>
      <section id="providers">
        <h2>Connect your preferred AI provider</h2>
        <div className="logos">
          <span><Command />OpenAI</span>
          <span className="claude"><b>✳</b>Anthropic</span>
          <span><Sparkle fill="currentColor" />Gemini</span>
          <span><GitFork />OpenRouter</span>
          <span className="groq">groq</span>
          <span><Box />Ollama</span>
          <button onClick={() => show('Model connections')}>+2 more</button>
        </div>
      </section>
      <section id="platform">
        <small>THE PLATFORM</small>
        <h2>From the first brief to final approval.</h2>
        <div className="grid three">
          {features.map(([Icon, title, desc]) => <article key={title}><Icon /><h3>{title}</h3><p>{desc}</p></article>)}
        </div>
      </section>
      <footer>
        <Brand />
        <span>Apache 2.0</span>
        <button onClick={auth}>Get started <ChevronRight /></button>
      </footer>
    </main>
    {modal && <Dialog title={modal} close={() => show('')}>
      {modal === 'How it works' ? <div className="stack">
        <small>STEP 0{step + 1} / 03</small>
        <h2>{walkthrough[step][0]}</h2>
        <p>{walkthrough[step][1]}</p>
        <button className="primary" onClick={() => step < 2 ? setStep(step + 1) : auth()}>
          {step < 2 ? 'Next' : 'Get started'} <ArrowRight />
        </button>
      </div> :
        modal === 'Self-host NEXORA' ? <div className="stack">
          <p>From the private source folder, copy .env.example to .env. Configure your host and start NEXORA with Docker Compose.</p>
          <pre>docker compose up -d --build</pre>
          <p>Open the address set in ORIGIN. For local Node setup and backups, see README.md in the source folder.</p>
        </div> :
          modal === 'Model connections' ? <div className="stack">
            <p>Connect OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, Ollama or a custom OpenAI-compatible endpoint. Each employee can use a different model.</p>
            <button onClick={auth}>Create account <ArrowRight /></button>
          </div> :
            <Form key={modal} label={modal} submit={async d => { await api(login ? '/api/login' : '/api/signup', d); await reload() }}>
              {!login && <Field name="name" label="Your name" autoComplete="name" required />}
              <Field name="email" label="Email" type="email" autoComplete="email" required />
              <Field name="password" label="Password" type="password" minLength={12} placeholder="At least 12 characters" autoComplete={login ? 'current-password' : 'new-password'} required />
              {invite && !login && <Field name="invite" label="Invitation code" required />}
              <button className="plain" type="button" onClick={() => show(login ? 'Create account' : 'Sign in')}>
                {login ? 'New here? Create account' : 'Already registered? Sign in'}
              </button>
            </Form>}
    </Dialog>}
  </div>
}
