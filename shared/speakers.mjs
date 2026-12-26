// Match the longest name first so "@UI Bot 1" never calls "Bot 1" or "UI Bot".
export function speakers(people, text, kind, selected = '') {
  const available = people.filter(a => a.active && !a.muted)
  const meeting = kind === 'meeting'
  const lower = text.trim().toLowerCase()
  if (/(?:^|\s)@all\b/i.test(lower)) return available
  const names = people.slice().sort((a, b) => b.name.length - a.name.length)
  const startsWithName = (part, a) => {
    const name = a.name.toLowerCase()
    return part.startsWith(name) && !/[\p{L}\p{N}_]/u.test(part.charAt(name.length))
  }
  const manager = available.find(a => a.tools.includes('delegate'))
  const mentions = [...lower.matchAll(/(?:^|\s)@/g)].map(match => {
    const tail = lower.slice(match.index + match[0].length)
    return names.find(a => startsWithName(tail, a)) || (/^manager\b/.test(tail) ? manager : undefined)
  })
  if (mentions.length) return available.filter(a => mentions.includes(a))
  if (!meeting) return kind === 'channel' ? [] : available
  const address = lower.replace(/^(?:hey|hi|hello|okay|ok)[,\s]+/, '')
  const named = names.find(a => startsWithName(address, a))
  if (named) return available.filter(a => a.id === named.id)
  if (/^(?:project )?manager\b/.test(address)) return manager ? [manager] : []
  const speaker = selected ? available.find(a => a.id === selected) : manager || available[0]
  return speaker ? [speaker] : []
}
