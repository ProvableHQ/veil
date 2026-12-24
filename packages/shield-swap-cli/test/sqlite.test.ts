import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openPrivateDatabase } from '../src/sqlite.js'

const directories: string[] = []
const connections: DatabaseSync[] = []
afterEach(async () => {
  for (const db of connections.splice(0)) { try { db.close() } catch { /* Already closed. */ } }
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

/** Creates an empty private database file on which another connection holds the write lock. */
async function contended() {
  const directory = await mkdtemp(join(tmpdir(), 'veil-sqlite-'))
  directories.push(directory)
  const path = join(directory, 'state.sqlite')
  await writeFile(path, '', { mode: 0o600 })
  const writer = new DatabaseSync(path)
  connections.push(writer)
  // Stands in for a second process that is partway through initializing the same database.
  writer.exec('BEGIN IMMEDIATE')
  return { path, writer }
}

describe('openPrivateDatabase', () => {
  it('waits for a concurrent writer instead of failing the switch to WAL', async () => {
    const { path, writer } = await contended()
    // SQLite refuses this lock upgrade immediately; busy_timeout does not apply to it.
    const opening = openPrivateDatabase(path)
    setTimeout(() => writer.exec('COMMIT'), 150)
    const db = await opening
    connections.push(db)
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
    expect(db.prepare('PRAGMA synchronous').get()).toEqual({ synchronous: 2 })
  })
  it('opens an existing WAL database while another connection is writing to it', async () => {
    const { path, writer } = await contended()
    writer.exec('COMMIT')
    connections.push(await openPrivateDatabase(path))
    writer.exec('BEGIN IMMEDIATE')
    // Already in WAL, so no exclusive lock is needed and nothing has to wait.
    const started = Date.now()
    connections.push(await openPrivateDatabase(path))
    expect(Date.now() - started).toBeLessThan(1000)
    writer.exec('COMMIT')
  })
})
