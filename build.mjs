import { build } from 'esbuild'
import { mkdir, copyFile, readdir, readFile, writeFile, unlink } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

await mkdir('dist', { recursive: true })
for (const file of await readdir('web')) {
  if (/\.(svg|webp)$/.test(file)) await copyFile('web/' + file, 'dist/' + file)
}
await build({
  entryPoints: ['web/app.tsx'], bundle: true, minify: true, target: 'es2022', outdir: 'dist',
  external: ['/*.webp'], loader: { '.woff2': 'file' }, jsx: 'automatic', legalComments: 'external'
})

const template = await readFile('web/index.html', 'utf8')
async function writePage(path, title, content) {
  const html = template.replace('{{title}}', title).replace('{{content}}', () => content)
  await writeFile('dist/' + path + '.html', html)
}
const application = '<div id="root"><div class="skeleton"></div></div><script defer src="/app.js"></script>'
await writePage('index', 'Workspace', '<noscript><a href="/home.html">NEXORA home</a></noscript>' + application)
await writePage('sign-in', 'Sign in', application)
await writePage('sign-up', 'Create account', application)

// Render the public pages once so navigation works without a client router.
const renderer = 'dist/render-' + process.pid + '.mjs'
await build({
  entryPoints: ['web/public.tsx'], platform: 'node', format: 'esm', bundle: true,
  packages: 'external', jsx: 'automatic', outfile: renderer
})
try {
  const { pages, renderPage } = await import(pathToFileURL(renderer).href)
  for (const page of pages) await writePage(page.path, page.title, renderPage(page))
} finally {
  await unlink(renderer)
}
