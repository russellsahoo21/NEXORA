import { fail, secret } from './db.mjs'
import { providerUrl, publicRequest } from './provider-url.mjs'
const bases = {
  OpenAI: 'https://api.openai.com/v1', Anthropic: 'https://api.anthropic.com/v1',
  'Google Gemini': 'https://generativelanguage.googleapis.com/v1beta/openai',
  Groq: 'https://api.groq.com/openai/v1', DeepSeek: 'https://api.deepseek.com',
  OpenRouter: 'https://openrouter.ai/api/v1', Ollama: process.env.OLLAMA_URL || 'http://127.0.0.1:11434/v1'
}
export const custom = JSON.parse(process.env.CUSTOM_ENDPOINTS || '{}')
export function endpoint(p) {
  if (p.kind === 'Custom' && p.baseUrl) return providerUrl(p.baseUrl)
  const url = p.kind === 'Custom' ? Object.hasOwn(custom, p.endpoint) && custom[p.endpoint] : bases[p.kind]
  if (!url || !/^https?:\/\//.test(url)) fail('Choose a host-configured endpoint')
  return url.replace(/\/$/, '')
}
export async function checked(url, options) {
  const r = await fetch(url, { ...options, redirect: 'error' })
  if (!r.ok) { await r.body?.cancel(); fail('Upstream HTTP ' + r.status + '. Check model, access and quota.', 502) }
  return r
}
export async function bounded(r, max = 2000000) {
  let s = '', decoder = new TextDecoder()
  for await (const chunk of r.body) {
    s += decoder.decode(chunk, { stream: true })
    if (s.length > max) fail('Upstream response too large')
  }
  return s + decoder.decode()
}
function auth(kind, key) {
  return kind === 'Anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : key ? { Authorization: 'Bearer ' + key } : {}
}
async function upstream(cid, p, path, options, key) {
  const send = p.kind === 'Custom' && p.baseUrl ? publicRequest : checked
  try {
    return await send(endpoint(p) + path, { ...options, headers: { ...auth(p.kind, key ?? await secret(cid, p.id)), ...options.headers } })
  } catch (error) {
    if (error.status || options.signal.aborted) throw error
    fail('Could not connect to the provider. Check Base URL and TLS.', 502)
  }
}
export async function models(cid, p, key) {
  const r = await upstream(cid, p, '/models', { signal: AbortSignal.timeout(12000) }, key)
  const data = JSON.parse(await bounded(r)).data
  if (!Array.isArray(data)) fail('No model catalogue returned')
  return [...new Set(data.map(m => m?.id).filter(x => typeof x === 'string' && x.trim() === x && x.length && x.length <= 120))].slice(0, 2000)
}
export async function generate(cid, p, a, prompt, signal, onText, key) {
  const claude = p.kind === 'Anthropic', standard = ['OpenAI', 'Groq', 'OpenRouter', 'DeepSeek'].includes(p.kind)
  const body = { model: a.model, stream: true, messages: [{ role: 'user', content: prompt.user }] }
  if (claude) Object.assign(body, { system: prompt.system, max_tokens: a.maxTokens })
  else {
    body.messages.unshift({ role: 'system', content: prompt.system })
    body[p.kind === 'OpenAI' ? 'max_completion_tokens' : 'max_tokens'] = a.maxTokens
    if (standard) body.stream_options = { include_usage: true }
  }
  const r = await upstream(cid, p, claude ? '/messages' : '/chat/completions', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }, key)
  let text = '', input = 0, output = 0, reported = null, buffer = '', size = 0, finished = false, cut = false
  function accept(d) {
    if (d.error || d.type === 'error') fail('Provider interrupted generation', 502)
    const u = d.usage || d.message?.usage
    input = u?.prompt_tokens ?? u?.input_tokens ?? input
    output = u?.completion_tokens ?? u?.output_tokens ?? output
    if (typeof u?.cost === 'number' && u.cost >= 0) reported = u.cost
    const first = d.choices?.[0], stop = first?.finish_reason || d.delta?.stop_reason
    if (stop || d.type === 'message_stop' || d.type === 'message') finished = true
    if (['length', 'max_tokens', 'content_filter'].includes(stop)) cut = true
    const delta = first?.delta?.content ?? first?.message?.content ?? d.delta?.text ?? d.content?.[0]?.text
    if (typeof delta === 'string' && delta) { text += delta; onText(delta) }
  }
  if (r.headers.get('content-type')?.includes('application/json')) { accept(JSON.parse(await bounded(r))); finished = true }
  else {
    const decoder = new TextDecoder()
    for await (const chunk of r.body) {
      size += chunk.length
      if (size > 4000000) fail('Response too large')
      buffer += decoder.decode(chunk, { stream: true })
      const lines = buffer.split('\n'); buffer = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') finished = true
        else if (payload) accept(JSON.parse(payload))
      }
    }
  }
  if (!finished || cut || !text.trim()) fail(cut ? 'Output truncated. Increase the output limit.' : 'Incomplete model response', 502)
  return {
    text: text.trim(),
    input: input || Math.ceil(prompt.user.length / 3 + prompt.system.length / 3),
    output: output || Math.ceil(text.length / 3),
    estimatedTokens: !input || !output,
    reported
  }
}
