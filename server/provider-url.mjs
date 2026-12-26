import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { fail } from './db.mjs'

const blocked = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['168.63.129.16', 32], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3]
]) blocked.addSubnet(network, prefix)
for (const [network, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) {
  blocked.addSubnet(network, prefix, 'ipv6')
}
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

function publicAddress(address, family) {
  return family === 4 ? !blocked.check(address) :
    family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

export function providerUrl(value) {
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.href.includes('?') || url.href.includes('#')) {
    fail('Enter a public HTTPS Base URL without credentials, query or fragment')
  }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const family = isIP(host)
  if (family ? !publicAddress(host, family) : !host.replace(/\.$/, '').includes('.') || /\.(localhost|local|internal|home\.arpa)\.?$/i.test(host)) {
    fail('Provider Base URL must use a public address')
  }
  return url.href.replace(/\/+$/, '')
}

export async function resolveProvider(value, signal) {
  const url = new URL(providerUrl(value))
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const family = isIP(host)
  signal.throwIfAborted()
  let abort
  let addresses
  try {
    addresses = family ? [{ address: host, family }] : await Promise.race([
      lookup(host, { all: true }),
      new Promise((_, reject) => {
        abort = () => reject(signal.reason)
        signal.addEventListener('abort', abort, { once: true })
      })
    ])
  } catch {
    signal.throwIfAborted()
    fail('Provider hostname could not be resolved', 502)
  } finally {
    if (abort) signal.removeEventListener('abort', abort)
  }
  signal.throwIfAborted()
  if (!addresses.length || addresses.some(({ address, family }) => !publicAddress(address, family))) {
    fail('Provider Base URL must resolve to public addresses')
  }
  return { url, target: addresses[0] }
}

export async function publicRequest(value, { method, headers, body, signal }) {
  const { url, target } = await resolveProvider(value, signal)
  return new Promise((resolve, reject) => {
    // Pin the validated address while preserving the hostname for TLS and HTTP.
    const req = request(url, {
      method, headers, signal, agent: false, rejectUnauthorized: true,
      lookup: (_host, options, done) => options.all ? done(null, [target]) : done(null, target.address, target.family)
    }, res => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.destroy()
        try { fail('Upstream HTTP ' + res.statusCode + '. Check model, access and quota.', 502) }
        catch (error) { reject(error) }
        return
      }
      resolve({ headers: new Headers(res.headers), body: res })
    })
    req.on('error', reject)
    req.end(body)
  })
}
