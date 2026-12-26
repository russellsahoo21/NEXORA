# HTTP API

The service is same-origin. All endpoints use JSON except uploads, file downloads, preview documents and event streams. Authenticate with the session cookie. Send the exact Origin header configured on the server and `X-Nexora: 1` on every POST. Errors have an error string and an HTTP failure status. Validation failures return 400, invalid sessions 401, forbidden actions 403, missing records 404, size violations 413, throttling 429 and upstream failures 502. Do not retry mutations blindly.

| Method | Route | Contract |
| --- | --- | --- |
| GET | /health | Returns ok |
| GET | /api/session | Returns user or null, companies and whether registration requires a code |
| POST | /api/signup | name, email, password of at least 12 characters, optional invite |
| POST | /api/login | email and password |
| POST | /api/logout | Empty object, revokes current session |
| POST | /api/companies | name, returns new company id |
| GET | /api/state | Company snapshot with revision, usage, jobs, audit, membership, config and file metadata |
| GET | /api/events | SSE events named sync, delta and ping. Refetch state on sync. Deltas contain id, room, agent and delta |
| POST | /api/action | Command envelope described below |
| POST | /api/models | Saved connection id or custom draft, returns models. Owner only |
| POST | /api/provider-test | Saved connection id or custom draft with model ID, returns connected after a successful generation. Owner only |
| POST | /api/search | query, returns up to four authorized document chunks |
| POST | /api/upload | Raw bytes, query parameters room and name. For a recording also send record=yes, consent=yes and integer days |
| GET | /api/file | File or recording id in query string, attachment response |
| GET | /api/preview | Website version id in query, sandboxed HTML. Optional scripts=yes for trusted code |

Every route from /api/state down requires `?company=<uuid>`. Put additional parameters after `&`. Use `shared/schema.mjs` for the validated entity payloads. All company members can read company state. Human accounts have no cross-company access without explicit membership. All mutations except creating a new company require operator or owner access. Max JSON size 1,200,000 bytes, ordinary uploads 5 MB, recordings 32 MB. Rate limits apply in process per minute, including 15 authentication attempts per peer address, 600 API requests per user and 20 combined model discovery and connection test requests per user. A reverse proxy shares a peer limit.

Provider checks accept `{ id }` for a saved connection. For a custom draft, send `{ draft: { baseUrl, key } }` or supply a configured alias in `draft.endpoint` in place of `baseUrl`. To reuse a saved key, include the connection `id`, leave the draft key empty and keep the saved destination. Connection tests require a `model` unless the saved connection supplies its default. Draft checks do not save credentials.

## Commands

Send a JSON object with op, optional id and data. A new entity returns an id. Updates generally require full form values. Read state again to obtain the current record. The browser client provides examples in web/. The following authenticated browser-console example creates a project without invoking a model.

```js
const { companies } = await fetch('/api/session').then(r => r.json())
const cid = companies[0].id
const res = await fetch('/api/action?company=' + cid, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Nexora': '1' },
  body: JSON.stringify({
    op: 'project',
    data: { name: 'Site', brief: 'Accessible landing page', due: '', members: [] }
  })
})
console.log(await res.json())
```

| op | id | data and effect |
| --- | --- | --- |
| company | omit | Company settings, owner only |
| member, removeMember | omit | Registered email, plus role for granting viewer or operator. Owner only |
| provider | optional connection | Provider definition, owner only. Empty key keeps the current secret. Destination immutable |
| disconnect | connection | Delete unassigned provider and secret, owner only |
| agent, team, project, note | optional entity | Create or edit using full corresponding schema |
| deleteNote, deleteRecording | record | Delete selected record |
| room | omit | Create group, channel, direct conversation or meeting. scheduled is Unix milliseconds or 0 |
| message | omit | room, thread, text, file, targets. Use empty strings for no thread and file, empty array for human-only post |
| assignChat | omit | Same as message plus assign={project, share:true}. Submit text directly to one project manager for planning instead of a chat reply |
| meeting | room | mode of start, mute, remove, interrupt or end. Include agent for participant controls |
| planMessage | manager reply | Pass project and share=true to plan only this reply. Repeats return the same plan ID. |
| planProject | project | Pass agent to delegate an empty project's brief to an active manager |
| delegate | meeting | Pass agent and share. Set end to true to close the meeting in the same transaction. For an unlinked meeting pass project. Sharing requires explicit consent when linking or including nonparticipants. Repeats return the existing plan ID. |
| task | omit | Create a backlog item. Empty parent, after array of prerequisites, due as ISO date or blank |
| run | task | Queue with its schedule or rerun immediately |
| revise | task | Revision directions as a string |
| decision | job | Boolean to release or reject a supervised run |
| approveTool | tool request | Owner boolean to approve or reject once |
| approve | task | Accept Review result |
| file | project | HTML string, save an immutable version and recompute checks |
| final | project | Latest file UUID, or complete for document-only projects |
| control | omit | Owner string pause, resume or stop |

The server derives workspace, identity and role from membership and session. Model responses cannot call these HTTP routes. A plan can only create bounded tasks for members with suitable permissions. External actions are separate approval records.
