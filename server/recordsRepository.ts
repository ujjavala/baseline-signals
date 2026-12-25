import initSqlJs, { type Database } from 'sql.js'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { RecordKind } from '../src/types'

export type RepositoryRecord = { id: string; kind: RecordKind; data: unknown; createdAt: string; isDemo: boolean }
const require = createRequire(import.meta.url)
const dbPath = resolve(process.env.CYCLEWISE_DB_PATH ?? 'data/cyclewise.sqlite')
mkdirSync(dirname(dbPath), { recursive: true })
let db: Database | undefined

function database(): Database {
  if (!db) throw new Error('Local database is still initializing.')
  return db
}
function persist() { writeFileSync(dbPath, database().export()) }

const wasmDirectory = dirname(require.resolve('sql.js'))
export const ready = initSqlJs({ locateFile: (file) => join(wasmDirectory, file) }).then((SQL) => {
  const bytes = existsSync(dbPath) ? new Uint8Array(readFileSync(dbPath)) : undefined
  db = bytes ? new SQL.Database(bytes) : new SQL.Database()
  database().run(`CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0
  )`)
  if (!bytes) persist()
})

export const recordsRepository = {
  ready,
  list(): RepositoryRecord[] {
    const statement = database().prepare('SELECT id, kind, data, created_at as createdAt, is_demo as isDemo FROM records ORDER BY created_at DESC, rowid DESC')
    const records: RepositoryRecord[] = []
    try {
      while (statement.step()) {
        const row = statement.getAsObject() as { id: string; kind: RecordKind; data: string; createdAt: string; isDemo: number }
        records.push({ ...row, data: JSON.parse(row.data), isDemo: Boolean(row.isDemo) })
      }
    } finally { statement.free() }
    return records
  },
  insert(record: Omit<RepositoryRecord, 'isDemo'>, isDemo = false) {
    database().run('INSERT INTO records (id, kind, data, created_at, is_demo) VALUES (?, ?, ?, ?, ?)', [record.id, record.kind, JSON.stringify(record.data), record.createdAt, Number(isDemo)])
    persist()
  },
  insertDemoBatch(records: Array<Omit<RepositoryRecord, 'isDemo'>>, isDemoPresent: boolean) {
    if (isDemoPresent) return false
    const connection = database()
    connection.run('BEGIN IMMEDIATE')
    try {
      for (const record of records) connection.run('INSERT INTO records (id, kind, data, created_at, is_demo) VALUES (?, ?, ?, ?, 1)', [record.id, record.kind, JSON.stringify(record.data), record.createdAt])
      connection.run('COMMIT')
      persist()
      return true
    } catch (error) {
      connection.run('ROLLBACK')
      throw error
    }
  },
  hasDemo() { return database().exec('SELECT 1 FROM records WHERE is_demo = 1 LIMIT 1').length > 0 },
  delete(id: string) {
    database().run('DELETE FROM records WHERE id = ?', [id])
    const changed = database().getRowsModified() > 0
    if (changed) persist()
    return changed
  },
  clear() { database().run('DELETE FROM records'); persist() },
  clearDemo() { database().run('DELETE FROM records WHERE is_demo = 1'); persist() },
  close() { db?.close(); db = undefined },
}
