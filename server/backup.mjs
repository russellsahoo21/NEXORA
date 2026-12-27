import { DatabaseSync, backup } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
if (process.env.DATABASE_URL) throw Error('Use a PostgreSQL backup for DATABASE_URL deployments.')
const dir = process.env.DATA_DIR || 'data'
const destination = process.env.BACKUP_DIR || 'backups'
mkdirSync(destination, { mode: 0o700, recursive: true })
const db = new DatabaseSync(dir + '/nexora.sqlite', { readOnly: true })
const path = destination + '/nexora-' + Date.now() + '.sqlite'
await backup(db, path)
db.close()
const check = new DatabaseSync(path, { readOnly: true })
if (check.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Backup integrity check failed')
check.close()
console.log('Verified ' + path + '. Store your master key separately.')
