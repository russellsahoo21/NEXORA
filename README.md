# NEXORA — Your AI Company

A private, self-hosted workspace for directing AI employees. Humans choose the models, approve sensitive actions and sign off on the work. Licensed under Apache-2.0. This is a single-host release candidate for trusted teams. Read [the implementation report](IMPLEMENTATION.md) before connecting real systems.

![NEXORA virtual office with AI employees](docs/screenshots/office.png)

## What you can do

- Recruit AI employees from role templates, choose a model per employee, and organize reporting lines in an org chart.
- Hold group meetings and one-to-one conversations with text or browser voice input. Generate minutes, decisions, and action suggestions.
- Delegate project work with dependencies, review generated files, approve sensitive actions, and export approved website source.
- Bring provider credentials, track token usage and costs, and set company spending limits.
- Use a company knowledge base and see how employees, conversations, files, and approvals connect from one workspace.

## Run from GitHub

Install Git and Node.js 24.12 or newer. In Windows PowerShell, run:

```powershell
git clone https://github.com/russellsahoo21/NEXORA.git
cd NEXORA
npm.cmd ci
npm.cmd run build
npm.cmd start
```

On macOS or Linux, use `npm` in place of `npm.cmd`. Open [http://127.0.0.1:4317](http://127.0.0.1:4317) and choose **Create your company**. Run the build again after changing frontend code. Restart the server after changing backend code.

## Start a portable build

Extract the whole archive. Install Node.js 24.12 or newer. The included server and UI run without an npm install. On Windows double-click **start.cmd**, or run this from the extracted directory in PowerShell, macOS Terminal or Linux.

```sh
node --env-file-if-exists=.env runtime/index.mjs
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Keep that terminal running for background work. Ctrl+C stops the server. Use the exact origin, including the host and port. A fresh instance has no accounts, seed data or keys.

For optional configuration, copy `.env.example` to `.env` with `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on Linux and macOS. Edit before starting. Never overwrite an existing configuration or key. Port conflict? Set both PORT and ORIGIN. Keep the bind address local. Use a private TLS reverse proxy and an invitation code for multi-user access. Do not expose this build directly on the Internet.

## Docker Compose

Use Docker Desktop with Linux containers on Windows or macOS, or Docker Engine with Compose v2 on Linux. From a Git clone, run `npm ci` and `npm run build` first. The image uses the resulting bundles, a non-root user, a read-only root filesystem, and named volumes. Copy the environment template first and set `SIGNUP_CODE`. Use `host.docker.internal` for services on your host and configure the host firewall so only trusted clients can reach them.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose logs -f nexora
```

Use the configured ORIGIN. Stop with `docker compose down`. Do not add `-v` unless you intend to destroy the database and keys. One application instance per volume. Docker and local Node use different stores. Do not mount the Docker socket into the web container.

## First website project

1. Choose **Create your company**, create your local account, then name your workspace. Set its objectives, departments, color and spending limit in **Settings**.
2. Under **Providers**, add a connection and enter the model ID and rates for your account. For Xkiros or another OpenAI-compatible service, choose **Custom (OpenAI-Compatible)** and enter the service's HTTPS API base URL, including any API prefix such as `/v1`, and its API key. **Discover models** loads IDs from `/models`. You can also type an ID directly. **Test connection** sends a small request to `/chat/completions` and may incur a provider charge. Built-in connection tests still check the model catalogue. For Ollama, choose the exact installed model tag. For a local OpenAI-compatible server such as LM Studio, choose a host alias configured in `CUSTOM_ENDPOINTS`.
3. Recruit a project manager, UI/UX designer, developer and QA tester using the templates. Select each model. Set the last three to report to the manager. Keep delegate, write and test permissions on their respective roles. Allow sufficient tokens for HTML and a generous timeout for local inference. Review mode lets work run and waits for your acceptance. Supervised mode also gates delegated runs. Autonomous mode can complete successful non-website work. Explicit messages, scheduled discussions and direct run requests authorize those model calls.
4. Create a project with those four members and a concrete brief. Choose **Meet** inside that project. For a one-to-one call, use an employee’s **Call** action. A scheduled meeting opens with one bounded round even when no browser is connected.
5. Type or press **Speak** for each voice turn. For example, ask for a responsive one-page coffee shop website with an accessible menu filter, inline CSS and no network dependencies. Group members see preceding contributions. Mention an employee with @Name to direct the next turn. Use the hand button to interrupt. Speak again after listening. Text works without microphone permission.
6. End the meeting to request minutes, decisions and assigned action suggestions. Use **Delegate with …** to explicitly share the brief with the project team and request a plan. Alternatively assign a **Plan** task. Review the generated subtasks, assignments and dependencies. A second delegation creates another plan. Each suggested action opens an editable task.
7. Watch **Projects** and **Approvals**. The manager must return a valid plan and may need a more capable model. Earlier work is supplied to dependent employees. Dependencies unlock at Review or Done. Approve gated runs, request revisions, or retry failed jobs after resolving the error. If the manager omitted a QA task, create one and assign it to the tester.
8. Inspect **Files** and **Preview**. Scripts are disabled by default. Only enable reviewed JavaScript. Check the static report and try the site manually. Edit the source and save a new version if needed. Rerun QA after changing the website. Review each task and use **Approve final**. Export the current source as a ZIP. Approval records a decision and does not deploy anything.

## Screenshots

Screenshots use a test company. The provider URL is a fixture.

### Connect a provider

![Custom provider form with Base URL, model discovery, and connection test](docs/screenshots/custom-provider.png)

### Organize employees

![Org chart showing a project manager and three employees](docs/screenshots/chart.png)

### Track project work

![Project board showing an assigned task and its status](docs/screenshots/project.png)

### Run a meeting

![Meeting room with four AI employee tiles and meeting controls](docs/screenshots/meeting.png)

## Voice and recordings

Browser speech recognition and speech synthesis need a compatible browser, available voices and permission. Localhost or HTTPS is required for capture. Speech recognition may use the browser vendor’s servers. The user confirms before enabling it. Select a voice per employee or use automatic assignment. Calls are one human speaking with agents in the browser. No third-party meeting account is needed.

Recording is optional. Confirm consent from everyone and choose 1 to 90 days. Microphone capture saves only the input. **Record tab** on supported browsers mixes microphone and shared tab audio. Choose only the NEXORA tab and share its audio. Browser or OS speech output may bypass tab audio. Video is never written to storage. Stop recording and wait for its link before closing the tab. Upload limit 32 MB. Recordings expire on the server, while transcripts are separate persistent records. Delete recordings explicitly when no longer needed. Backups may retain older copies.

## Operating model

- SQLite WAL stores users, sessions, membership, company state, a separate encrypted key vault, document chunks, file blobs and an audit log. Versioned migrations run on startup. Each company mutation commits synchronously in a transaction. Work runs in the Node process with four concurrent jobs, one per employee and room at a time. Closing the tab does not stop the worker.
- Server-sent events stream text and notify clients to refresh. A pending-company index limits idle scans. Jobs wake on user actions, completion and a one-second scheduling tick. Restart recovers interrupted model jobs. A model request may be billed twice after a crash. Interrupted external actions are never automatically replayed. Check their effects manually.
- Role assignments, workload, run logs and costs are inspectable. The current spend counter uses provider-reported cost when supplied, otherwise the configured estimate. Enter rates in USD per million tokens. Zero means unpriced. To account accurately for different models, use separate connection profiles with the correct rates. When a limit is set both rates must be positive. The worker reserves a conservative input byte count plus the output cap before calling a model. Uncertain calls count their full reservation. Token and spending limits are lifetime controls. Use provider-side limits as well. Estimates, caching, hidden reasoning, changing prices and incomplete upstream reporting can diverge from invoices.
- Chat uses recent room or thread turns. Work includes bounded predecessor summaries, relevant documents and the current site when needed. The knowledge editor indexes text, CSV, Markdown and JSON. Retrieval filters scope before ranking. Set EMBED_URL to a trusted Ollama `/api/embed` endpoint and EMBED_MODEL to an installed embedding model for semantic ranking. Resave existing documents to reindex after enabling or changing the model. Missing embeddings fall back to keyword overlap. Indexed content is sent to that host. No cross-company retrieval.
- All human members can inspect company content. Only grant membership to trusted collaborators. Owners manage access, providers, limits, pause and external approvals. Operators manage agents, conversations, knowledge and projects and may spend model budget. Viewers can read content including files and messages. Department and employee visibility apply to AI context. People needing distinct human access boundaries should use separate companies.
- The company switcher creates additional companies. Ctrl+K opens search and actions. The bell shows responses, mentions, overdue or blocked work and budget risks. Emergency stop cancels current and queued work and future meeting starts. It cannot undo completed external effects. Review stopped jobs individually before rerunning.

## Configuration and tools

See [.env.example](.env.example). Keep these host-level settings private. All companies on a host can select the endpoints and request the tools the host enables. Separate installations are required for mutually untrusted organizations with different host credentials. Never expose internal administrative URLs or broad credentials. Configure HTTPS for remote providers. Redirects are refused.

```dotenv
CUSTOM_ENDPOINTS='{"Local":"http://127.0.0.1:1234/v1"}'
TOOLS_JSON='{"search":{"type":"search","url":"https://search.example.invalid/query","description":"Search approved sources. Args {query}"},"lookup":{"type":"http","url":"https://api.example.invalid/lookup","token":"replace","description":"Read lookup. Args {id}"},"docs":{"type":"mcp","url":"https://mcp.example.invalid/mcp","tool":"find_docs","description":"Search docs. Args {query}"}}'
```

These are schema examples only. Configure a real, trusted HTTP POST search service for web research, an HTTP JSON endpoint or a named MCP tool. Search requires research permission. Other remote tools require integration. Work tasks may propose one request with JSON arguments. The owner must inspect the exact arguments and approve before execution. The bounded response returns to the agent as untrusted context. MCP supports a limited Streamable HTTP initialize and tools/call exchange, without discovery, OAuth negotiation or long-lived sessions. No built-in payments, deployments or destructive production connectors are enabled. Restrict the upstream’s rights and enforce argument validation there.

For optional terminal work run the Node server on a dedicated isolated host with a restricted Docker daemon. Pre-pull `node:24-alpine`, set `RUNNER=docker`, enable terminal for the employee and approve the exact request. The CLI runner starts an ephemeral non-root container with no network, no host directories, a read-only root, a small tmpfs, CPU, memory, process and wall-clock limits. It only receives the latest index.html. Output goes back to review. The normal Compose deployment intentionally has no Docker daemon access. Do not use this optional runner for hostile multi-tenant code. An isolated VM and separate execution broker are recommended before doing so.

## Backup and recovery

Run `node runtime/backup.mjs` for the default local path, `node --env-file-if-exists=.env runtime/backup.mjs` for custom settings or `docker compose exec nexora node runtime/backup.mjs`. The SQLite online backup is verified using integrity_check. Retain the timestamped database off-host in encrypted storage. Keep the matching MASTER_KEY or data/master.key separately in a secrets manager. The key is essential for recovery. Restrict both directories to the service account. Plaintext workspace content is present in the database.

For a local restore, stop NEXORA. Preserve the old data directory intact. Create a fresh directory, copy the snapshot as nexora.sqlite, restore the matching master.key or MASTER_KEY, and start with DATA_DIR pointing at it. Never mix old WAL files with a snapshot. In Compose use a fresh volume, restore the same files with node user ownership and restart one instance. Test restores in an isolated environment with external access blocked. Invalidate old sessions and review pending work before reconnecting. Do not reuse a volume upgraded by a newer schema with an older server.

## Development

```sh
npm ci
npm run check
npm run build
npm test
npm run test:browser
npm start
```

Use npm.cmd in PowerShell if script execution is restricted. Chrome must be installed for the browser checks. Set BROWSER to another Playwright-supported channel if needed. Build regenerates dist and runtime. The Dockerfile uses these exact bundles. After editing source, rebuild before using start.cmd or Compose. The API test uses a local fixture with a temporary database and no paid calls. Set PREVIEW_BROWSER=1 and TEST_PORTABLE=1 before running npm test to exercise the bundled website preview in Chrome. Ports 4378 and 4379 are reserved during tests.

Read [API.md](API.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [IMPLEMENTATION.md](IMPLEMENTATION.md).
