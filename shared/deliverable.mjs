import { parse, serialize } from 'parse5'

// A report may contain examples as well as a complete page. Never promote a fragment.
export function websiteSource(report = '') {
  if (!/<\/html>/i.test(report)) return ''
  const blocks = [...report.matchAll(/^`{3}(html|css|javascript|js)[ \t]*\r?\n([\s\S]*?)^`{3}[ \t]*\r?$/gim)]
  const code = language => blocks.filter(b => language.test(b[1])).map(b => b[2])
  const pages = code(/^html$/i).filter(x => /<html\b/i.test(x) && /<\/html>/i.test(x))
  const html = pages.length === 1 ? pages[0] : /^\s*(?:<!doctype html>|<html\b)/i.test(report) && /<\/html>\s*$/i.test(report) ? report : ''
  if (!html) return ''
  const css = code(/^css$/i), js = code(/^(javascript|js)$/i)
  if (!css.length && !js.length) return html.trim()
  const doc = parse(html)
  const root = doc.childNodes.find(n => n.tagName === 'html')
  const head = root.childNodes.find(n => n.tagName === 'head')
  const body = root.childNodes.find(n => n.tagName === 'body')
  if (!head || !body) return ''
  function inline(parent, tag, value) {
    const el = { nodeName: tag, tagName: tag, namespaceURI: root.namespaceURI, attrs: [], childNodes: [], parentNode: parent }
    el.childNodes.push({ nodeName: '#text', value, parentNode: el })
    parent.childNodes.push(el)
  }
  // Only pair one local stylesheet/script with one matching block.
  for (const [tag, attr, snippets, target, container] of [
    ['link', 'href', css, 'style', head], ['script', 'src', js, 'script', body]
  ]) {
    if (snippets.length !== 1) continue
    const refs = [...head.childNodes, ...body.childNodes].filter(n => n.tagName === tag &&
      n.attrs.some(a => a.name === attr && /^(?:\.\/)?[\w.-]+\.(css|js)$/i.test(a.value)))
    if (refs.length > 1) continue
    if (refs.length) {
      const siblings = refs[0].parentNode.childNodes
      siblings.splice(siblings.indexOf(refs[0]), 1)
    }
    inline(container, target, snippets[0])
  }
  return serialize(doc)
}

export function staticPreview(source) {
  const doc = parse(source)
  const stack = [doc]
  while (stack.length) {
    const node = stack.pop()
    if (node.attrs) node.attrs = node.attrs.filter(a => !/^on|^(href|action|formaction|target)$/i.test(a.name))
    if (!node.childNodes) continue
    node.childNodes = node.childNodes.filter(n => !['base', 'meta', 'script', 'iframe', 'object', 'embed', 'link', 'template'].includes(n.tagName))
    stack.push(...node.childNodes)
  }
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">` + serialize(doc).replace(/^<!doctype html>/i, '')
}
