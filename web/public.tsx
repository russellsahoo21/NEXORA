import { renderToStaticMarkup } from 'react-dom/server'
import { ArrowRight, ArrowUpRight, Github, GitBranch, LockKeyhole, KeyRound, Server, Plus, Cable, Globe, Monitor } from 'lucide-react'
import { Brand, Portrait, ProviderIcon } from './ui'
import { roles } from './roles'

const repository = 'https://github.com/russellsahoo21/NEXORA'
const providers = ['OpenAI', 'Anthropic', 'Gemini', 'OpenRouter', 'DeepSeek', 'Groq', 'Ollama']
const walkthrough = [
  ['Assemble your team', 'Choose a model for each role. Give your manager permission to delegate, your developer permission to write, and your tester permission to check the result.', 'team', 'An org chart showing a project manager, developer, designer and tester'],
  ['Talk through a project', 'Bring employees into a meeting by voice or text. Review the minutes, turn suggestions into tasks, and let your manager assign the work.', 'meeting', 'A meeting with four employees and live audio controls'],
  ['Review the result', 'Follow each task on the board. Preview a website, inspect its checks, and request changes before approving the version you want to export.', 'review', 'Task result with actions to request changes or approve']
]
const questions = [
  ['Which models can I use?', 'Connect OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek or Ollama. For Xkiros and other OpenAI-compatible services, choose Custom and enter the API base URL. Discover models or enter an ID yourself.'],
  ['Can I run NEXORA on my own computer?', 'Yes. Clone the GitHub repository, install Node.js 24.12 or newer, then run npm ci, npm run build and npm start. Open http://127.0.0.1:4317 in your browser. The setup guide also covers Docker Compose.'],
  ['What does it cost?', 'NEXORA is open source under Apache 2.0. Connected providers can charge for model requests. Enter your token rates to track estimated usage, or use an installed local model with Ollama.'],
  ['Where does my data go?', 'Your host stores company data and encrypts provider keys. Model requests send relevant context to your selected providers. Browser speech recognition may send audio to the browser vendor.'],
  ['Can employees take actions without me?', 'You choose permissions and review settings for each employee. The owner approves external tool calls individually. Final approval records your decision, and you control deployment.'],
  ['Do I need a microphone for meetings?', 'You can run an entire meeting by typing. Voice input is optional. Mention an employee by name with @ to direct a question to them.'],
  ['Can I close my browser while tasks run?', 'Yes. Jobs and scheduled meetings run on the NEXORA server. Keep the server running and return to Projects to review the results.']
]

function Start({ label = 'Get started' }) {
  return <a className="btn primary" href="/sign-up.html">{label} <ArrowRight /></a>
}

function Home() {
  return <>
    <section className="hero">
      <img className="hero-art" src="/studio.webp" fetchPriority="high" alt="Three robot teammates working together in a studio at sunset" />
      <div className="land-width">
        <div className="pitch">
          <a className="source-link" href={repository}><GitBranch />Open source <span />Self-hosted<ArrowUpRight /></a>
          <h1>Build your own<br />AI company.</h1>
          <p>Recruit AI employees, run voice meetings, and turn a project brief into work you can review and ship.</p>
          <div className="row ctas">
            <Start label="Create your company" />
            <a className="btn" href="/how-it-works.html">How it works <ArrowRight /></a>
          </div>
        </div>
      </div>
    </section>
    <section id="providers" className="land-width">
      <h2>Bring your own models</h2>
      <div className="logos">
        {providers.map(name => <a key={name} href="/providers.html"><ProviderIcon kind={name} />{name}</a>)}
        <a className="custom-link" href="/providers.html#custom"><Plus />Custom</a>
      </div>
    </section>
    <section className="land-width chapter">
      <div className="row wrap between">
        <h2>Meet your AI team</h2>
        <a className="more" href="/ai-team.html">See all roles <ArrowRight /></a>
      </div>
      <div className="role-sample">
        {roles.slice(0, 4).map(([role, , skills], i) => <a className="role-card" href={'/ai-team.html#role-' + i} key={role}>
          <Portrait index={i} />
          <h3>{role}</h3><p>{skills}</p>
        </a>)}
      </div>
    </section>
    <section className="land-width chapter split ownership">
      <img className="walk-art" src="/workbench.webp" alt="A robot refining the design of a travel site" />
      <div>
        <h2>You decide what ships</h2>
        <p>Keep the work on your own host. Set a company budget, inspect run history, and approve each external tool request.</p>
        <ul>
          <li><Server />Local storage and Docker support</li>
          <li><KeyRound />Encrypted provider keys</li>
          <li><LockKeyhole />Owner, operator, and viewer permissions</li>
        </ul>
        <a href={repository + '#run-from-github'}>Read the setup guide <ArrowUpRight /></a>
      </div>
    </section>
  </>
}

function Team() {
  return <div className="land-width guide">
    <header>
      <h1>Meet your AI team</h1>
      <p>Start with a role template or define your own. Set each employee’s model, reporting line, and permissions when you recruit them.</p>
    </header>
    <div className="role-catalog">
      {roles.slice(0, -1).map(([name, department, skills, tools], i) => <section id={'role-' + i} key={name}>
        <Portrait index={i} />
        <div>
          <small>{department}</small>
          <h2>{name}</h2>
          <p>{skills}</p>
        </div>
        <div className="role-tools"><span>Tools</span>{tools.split(' ').map(tool => <span key={tool}>{tool}</span>)}</div>
      </section>)}
    </div>
    <a className="more" href="/how-it-works.html">See how the team works together <ArrowRight /></a>
  </div>
}

function Workflow() {
  return <div className="land-width guide">
    <header>
      <h1>How it works</h1>
      <p>Follow a website project from the first assignment to the final review.</p>
    </header>
    {walkthrough.map(([title, text, image, alt], i) => <section key={title} className="process-step split">
      <div>
        <h2><span>{i + 1}</span>{title}</h2>
        <p>{text}</p>
        {i === 0 && <a className="more" href="/ai-team.html">Explore employee roles <ArrowRight /></a>}
      </div>
      <div className="walk-preview"><img src={'/' + image + '-preview.webp'} alt={alt} /></div>
    </section>)}
  </div>
}

function Providers() {
  return <div className="land-width guide">
    <header>
      <h1>Connect your AI providers</h1>
      <p>Open Providers in your workspace and choose Connect provider. You can use a different model for each employee.</p>
    </header>
    <div className="provider-guide">
      <section>
        <h2><Globe />Hosted models</h2>
        <p>Choose a provider, add your API key, and enter a model ID from your account.</p>
        <div className="provider-list">{providers.slice(0, -1).map(name => <span key={name}><ProviderIcon kind={name} />{name}</span>)}</div>
      </section>
      <section>
        <h2><Monitor />Local models</h2>
        <p>Choose Ollama and enter your installed model tag. For LM Studio, configure a host endpoint in the server’s environment file.</p>
        <a className="more" href={repository + '#configuration-and-tools'}>Host configuration <ArrowUpRight /></a>
      </section>
      <section id="custom">
        <h2><Cable />OpenAI-compatible services</h2>
        <p>For Xkiros or another compatible API, select <strong>Custom (OpenAI-Compatible)</strong>.</p>
        <ol>
          <li>Enter the public HTTPS base URL, including the provider’s API prefix, and add your key.</li>
          <li>Use <strong>Discover models</strong> to load IDs from <code>/models</code>, or type the model ID yourself.</li>
          <li>Use <strong>Test connection</strong> to send a short completion. Your provider may charge for this request.</li>
        </ol>
      </section>
    </div>
  </div>
}

function FAQ() {
  return <div id="faq" className="land-width guide split">
    <header>
      <h1>Frequently asked questions</h1>
      <p>Find answers about setup, model costs, privacy, and running your team.</p>
      <a className="more" href={repository + '#run-from-github'}>Read the setup guide <ArrowUpRight /></a>
    </header>
    <div>{questions.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<Plus /></summary><p>{a}</p></details>)}</div>
  </div>
}

export const pages = [
  { path: 'home', title: 'Your AI company', content: Home },
  { path: 'ai-team', title: 'AI team', content: Team },
  { path: 'how-it-works', title: 'How it works', content: Workflow },
  { path: 'providers', title: 'Providers', content: Providers },
  { path: 'faq', title: 'FAQ', content: FAQ }
]

export function renderPage({ path, content: Content }: typeof pages[number]) {
  return renderToStaticMarkup(<div className="landing" id="top">
    <nav className="top land-width" aria-label="Main">
      <a href="/home.html" aria-label="NEXORA home"><Brand /></a>
      <div className="navlinks">
        {pages.slice(1).map(page => <a href={'/' + page.path + '.html'} key={page.path} aria-current={path === page.path ? 'page' : undefined}>{page.title}</a>)}
      </div>
      <div className="row">
        <a className="repo-link" href={repository} aria-label="GitHub repository"><Github /></a>
        <a className="signin" href="/sign-in.html">Sign in</a>
        <Start />
      </div>
    </nav>
    <main>
      <Content />
      <section className="closing land-width">
        <h2>Open your virtual office</h2>
        <Start />
      </section>
    </main>
    <footer className="land-width">
      <Brand />
      <a href={repository + '/blob/main/LICENSE'}>Apache 2.0</a>
      <a href={repository}>GitHub</a>
      <a href="#top">Back to top</a>
    </footer>
  </div>)
}
