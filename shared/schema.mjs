import { z } from 'zod'
const short = z.string().trim().min(1).max(120), text = z.string().trim().max(12000), ref = z.string().max(40), ids = z.array(z.uuid()).max(1000).refine(a => new Set(a).size === a.length), amount = z.number().nonnegative().max(1e8)
export const tools = ['delegate', 'write', 'test', 'memory', 'research', 'integration', 'terminal']
export const kinds = ['OpenAI', 'Anthropic', 'Google Gemini', 'OpenRouter', 'Groq', 'DeepSeek', 'Ollama', 'Custom']
export const customProviderLabel = 'Custom (OpenAI-Compatible)'
export const providerDraft = z.object({
  baseUrl: z.string().trim().max(2048).default(''),
  endpoint: z.string().max(80).default(''),
  key: z.string().trim().max(4096).regex(/^[\x21-\x7e]*$/, 'Invalid API key')
})
export const company = z.object({
  name: short,
  objectives: text,
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  limit: amount,
  departments: z.array(short).min(1).max(200)
})
export const provider = z.object({
  name: short,
  kind: z.enum(kinds),
  model: short,
  endpoint: providerDraft.shape.endpoint,
  baseUrl: providerDraft.shape.baseUrl,
  input: amount,
  output: amount,
  key: z.string().trim().max(4096)
})
export const agent = z.object({
  name: short, role: short, avatar: z.string().max(10), personality: text, skills: text, instructions: text, responsibilities: text,
  dept: short, manager: ref, provider: ref, model: short, autonomy: z.enum(['Supervised', 'Review', 'Autonomous']),
  tools: z.array(z.enum(tools)), budget: z.int().min(0).max(1e10), maxTokens: z.int().min(256).max(32000),
  retries: z.int().min(0).max(5), timeout: z.int().min(10).max(600), voice: z.string().max(300), active: z.boolean()
})
export const team = z.object({ name: short, members: ids })
export const project = team.extend({ brief: text, due: z.string().max(24) })
export const task = z.object({
  name: short,
  description: text,
  project: z.uuid(),
  agent: z.uuid(),
  kind: z.enum(['Work', 'Plan', 'Website', 'QA']),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
  due: z.string().max(24),
  after: ids,
  parent: ref,
  scheduled: z.number().nonnegative()
})
export const room = team.extend({
  kind: z.enum(['channel', 'direct', 'group', 'meeting']),
  dept: z.string().max(120),
  agenda: text,
  project: ref,
  scheduled: z.number().nonnegative()
})
export const note = z.object({ name: short, body: z.string().trim().min(1).max(100000), scope: z.enum(['company', 'agent', 'project', 'department']), target: z.string().max(120) })
export const credentials = z.object({ name: short.optional(), email: z.email().max(254).toLowerCase(), password: z.string().min(12).max(250), invite: z.string().max(250).optional() })
export const message = z.object({ room: z.uuid(), text: text, thread: ref, targets: ids, file: ref })
export const plan = z.object({
  summary: short.or(text.min(1)), tasks: z.array(z.object({
    name: short,
    description: text,
    agent: short,
    kind: z.enum(['Work', 'Website', 'QA']),
    after: z.array(z.int().min(0)).max(12)
  })).min(1).max(12)
})
export const summary = z.object({ summary: text.min(1), decisions: z.array(short.or(text)).max(30), actions: z.array(z.object({ name: short, agent: short })).max(30) })
export const request = z.object({ tool: z.string().min(1).max(100), args: z.record(z.string().max(100), z.json()) })
