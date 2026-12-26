import { spawn } from 'node:child_process'
import './runtime/index.mjs'

const origin = process.env.ORIGIN || 'http://127.0.0.1:' + (process.env.PORT || 4317)
if (process.platform === 'win32' && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin) && !process.env.NO_OPEN) {
  const r = await fetch(origin + '/health').catch(() => null)
  if (r?.ok) spawn('explorer.exe', [origin], { windowsHide: true, stdio: 'ignore' })
    .on('error', () => console.log('Open ' + origin + ' in your browser.'))
}
