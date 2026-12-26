import assert from 'node:assert/strict'
import dns from 'node:dns/promises'
import https from 'node:https'
import http from 'node:http'
import { syncBuiltinESMExports } from 'node:module'

// Keep the test server offline while exercising address validation and pinning.
const publicAddress = { address: '93.184.215.14', family: 4 }
dns.lookup = async (host, options) => {
  assert.equal(options.all, true)
  if (host === 'mixed.fixture') return [publicAddress, { address: '::1', family: 6 }]
  assert.equal(host, 'provider.fixture')
  return [publicAddress]
}
https.request = (url, options, callback) => {
  assert.equal(url.hostname, 'provider.fixture')
  assert.equal(url.protocol, 'https:')
  assert.equal(options.agent, false)
  assert.equal(options.rejectUnauthorized, true)
  options.lookup(url.hostname, { all: true }, (error, addresses) => {
    assert.ifError(error)
    assert.deepEqual(addresses, [publicAddress])
  })
  return http.request(process.env.PROVIDER_FIXTURE_ORIGIN + url.pathname, {
    method: options.method, headers: options.headers, signal: options.signal
  }, callback)
}
syncBuiltinESMExports()
