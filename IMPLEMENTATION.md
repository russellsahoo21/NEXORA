# NEXORA 0.1.0 · Implementation report

**Status — private single-host build for evaluation.** Source, compiled application, automated tests and operating instructions are included. Nothing has been published or deployed externally. This build has not passed an end-to-end trial with a live model, microphone or deployment infrastructure. It should not be treated as production-certified.

## What is implemented

| Area | Delivered |
| --- | --- |
| Organization | Local accounts, multiple companies, company colors and objectives, department management, teams, clickable reporting tree, nine templates and custom roles |
| Employees | Instructions, personality, skills, responsibilities, avatar, manager, department, provider and model, voice, availability, memory, autonomy, limits and tool grants |
| Models | OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, Ollama and host-registered OpenAI-compatible endpoints. Encrypted secrets, connection tests, streamed text, usage and spend reservations |
| Work | Persistent scheduling, dependencies, bounded manager plans, queued handoffs, retries, approval gates, stop and resume, project context and review feedback |
| Meetings | One-to-one and group rooms, browser speech input and output, muting, interruption, agendas, planned starts, transcript, model minutes, action-to-task conversion, opt-in microphone or supported tab-audio recording |
| Communications | Direct, department and group conversations, mentions, threads, attachments, history search and activity notifications |
| Projects | Board, list, calendar, timeline, automated counts, priorities, deadlines, subtasks, revision requests, document and website versions, editable HTML, ZIP export, checks, QA and final approval |
| Knowledge | Text import and indexing, scoped retrieval, recent turns, project handoffs, employee notes, optional Ollama embeddings, memory editing and deletion |
| Operations | Responsive UI, themes, keyboard search, virtual office, status and approval views, workload, usage, failure and audit views, backup command, migrations and Docker Compose |

## Acceptance evidence

| Workflow | Result |
| --- | --- |
| Create company, connect a provider and recruit manager, designer, developer and tester | Chrome passed signup, company setup, connection configuration, recruitment and hierarchy checks. Model-list connectivity passed against an isolated local fixture. |
| Start and control a group meeting | Chrome opened a four-person project meeting, muted and unmuted a participant, and ended it. Live audio and speech services were not exercised. |
| Discuss a website and delegate | The transport test posted a brief and verified sequential context, minutes, generated plan validation, permission gates and dependency execution using test-only provider responses. |
| Produce and inspect work | The real worker saved an HTML artifact and review output, ran the actual document checks, and served a restricted preview. Chrome clicked a button in that preview and verified the result. The input HTML came from a test fixture. |
| Review and approve | Early approval was rejected. Approval succeeded after review and QA. A changed website with a failed heading check invalidated sign-off. |
| Resilience and access | Tests covered access denial across accounts, read-only membership, scope filtering, reporting cycles, encrypted key use, external tool approval and replay rejection, emergency stop, budget limits, timed work after restart, online backup and recovery into a fresh directory. |
| Build | TypeScript, client/server bundling, clean cached npm installation on Windows, browser and transport tests passed. Docker Compose configuration validated. The Docker daemon was unavailable. |

The transport fixture exists only in test/workflows.test.mjs. It exercises the real HTTP path, queue, persistence and authorization without paying a provider. No fixture is loaded by the application. There is no automatic offline AI fallback. Use the first-project guide in README.md with your own model to complete the real acceptance run.

## Engineering decisions and limits

- **Deployment.** React and TypeScript, a Node HTTP API, SQLite WAL, an in-process durable queue and server-sent events reduce installation requirements. Run one process per database. The worker must stay alive. Company snapshots are serialized as JSON. Large histories and high concurrency will need normalized storage, pagination, a separate queue and load testing. No HA, distributed locking or multi-node failover.
- **Preview.** Use the prebuilt local launcher. An external Chrome window timed out connecting to the isolated development server. Chrome inside the launch environment passed the workflows. There is no hosted preview, public repository or running remote service.
- **Models and planning.** Live credentials were unavailable. The local model installation was larger than available free memory during testing. Provider-specific parameters, streaming, model IDs and charges need live verification. Model selection is per employee. Rates are per connection. Planning uses a validated, bounded response with up to 12 direct tasks. Each room round has up to 20 responders. Employees can use earlier contributions and task output, with no open-ended autonomous conversations. Scheduled starts are one-time. Risk flags use deadlines, failures and budgets. Notifications are in-app only.
- **Autonomy and review.** Review mode allows successors to begin once a result reaches review. Use supervised delegates for mandatory pre-run checkpoints. Project acceptance requires manual sign-off. Manager relationships guide prompts. Delegation authority is based on project membership and the delegate tool, without a strict direct-report-only rule. No automatic production deployment, payment or arbitrary destructive action is built in.
- **Voice.** Single human and AI participants using the browser speech APIs, one spoken input turn at a time. There is no multi-human WebRTC bridge, LiveKit server or dedicated local STT/TTS engine. Voice inventory, recognition privacy, recording support, playback capture and microphone access depend on the browser and OS. The transcript persists separately from recording retention.
- **Files and QA.** Generated sites are self-contained HTML with inline scripts and styles. Other text deliverables are Markdown. The eight checks inspect structure, accessibility basics and classic script syntax. They do not prove functionality or visual quality. Interactive Chrome testing was performed on the fixture. Arbitrary generated sites do not undergo unattended browser interaction. No general repository IDE, dependency installer or collaborative filesystem.
- **External tools.** Optional HTTP research, API, MCP and Docker runner require a trusted operator to register services. The HTTP approval path was verified against a private endpoint fixture. Live research, embeddings, MCP servers and Docker execution remain unverified. One approved tool call is supported per Work job. No automatic external tool discovery or plugin marketplace.
- **Memory and privacy.** Semantic search requires a configured embeddings service. Keyword matching is the default. Context compression uses bounded history and extracts plus model minutes. Binary attachments are stored but not OCR-indexed. All authorized human members can read company records including direct messages and agent memories. Scope labels restrict model retrieval. Separate companies or installations are needed for independent human confidentiality boundaries.
- **Security and scale.** There is no SSO, MFA, password-reset mail, antivirus, immutable external audit sink, third-party penetration test, live vulnerability scan or production load test. Member access uses local accounts. Read SECURITY.md before enabling remote access. The virtual office illustration is decorative. Status pins show up to five employees and the directory shows all. Branding uses a color and monogram. Task movement reflects execution and approvals, not free dragging.

## Release checklist

1. Rehearse using one real provider or local model, including failures, tool permissions and rate cards.
2. Confirm browser voice permissions, recording capture, consent and deletion behavior on target devices.
3. Review host tools and storage boundaries. Run the Compose image on the target system, test resource limits, restore an encrypted off-host backup, and review logs.
4. Complete a dependency and security review, multi-user load test and accessibility review before exposing any service to additional users.
