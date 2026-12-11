import { createHash } from 'node:crypto'
import { readFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { XstockClient, emptyXstockEvidenceState, xstockSourceKey, type XstockEvidenceStore, type XstockSource, type XstockEvidenceState } from '@provablehq/shield-swap-sdk'
import { openPrivateDatabase } from './sqlite.js'
import { STATE_ROOT } from './state-files.js'

/**
 * Opens transactional multiplier evidence shared across accounts and processes.
 * Loads SQLite lazily on first use; requires Node 22.13+. Imports existing JSON
 * evidence on first access to a source without lowering its generation, revision, or slot.
 * Legacy CLI writers must be stopped before migration; an existing legacy lock blocks import.
 * @param directory Storage root containing evidence.sqlite and any legacy source JSON files.
 * @returns Durable source store with close() to release its lazy database connection.
 * @throws Returned methods reject corrupt data, active legacy writers, and database failures.
 * @example
 * const store = fileXstockEvidenceStore('.shield-swap/xstocks')
 * try { const state = await store.read(source) } finally { await store.close() }
 */
export function fileXstockEvidenceStore(directory: string): XstockEvidenceStore & { close(): Promise<void> } {
  let opening: ReturnType<typeof openPrivateDatabase> | undefined
  const database = () => opening ??= openPrivateDatabase(join(directory, 'evidence.sqlite')).then(db => {
    try {
      db.exec('CREATE TABLE IF NOT EXISTS xstock_evidence (source TEXT PRIMARY KEY, data TEXT NOT NULL)')
      return db
    } catch (error) { db.close(); throw error }
  }).catch((error: unknown) => {
    // Forget a failed open, such as a transient SQLITE_BUSY, so the next call retries.
    opening = undefined
    throw error
  })
  const legacy = async (source: XstockSource): Promise<XstockEvidenceState> => {
    const name = createHash('sha256').update(xstockSourceKey(source)).digest('hex')
    try {
      await lstat(join(directory, `${name}.lock`))
      throw new Error('Legacy xStock writer lock exists; stop old CLI processes before migrating evidence')
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    try { return JSON.parse(await readFile(join(directory, `${name}.json`), 'utf8')) as XstockEvidenceState }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyXstockEvidenceState()
      throw error
    }
  }
  const read = async (source: XstockSource): Promise<XstockEvidenceState> => {
    const db = await database()
    const key = xstockSourceKey(source)
    const row = db.prepare('SELECT data FROM xstock_evidence WHERE source = ?').get(key)
    if (row) return JSON.parse(row.data as string) as XstockEvidenceState
    // Import without replacing a source another process has already committed.
    const initial = await legacy(source)
    db.prepare('INSERT OR IGNORE INTO xstock_evidence(source, data) VALUES (?, ?)').run(key, JSON.stringify(initial))
    const saved = db.prepare('SELECT data FROM xstock_evidence WHERE source = ?').get(key)!
    return JSON.parse(saved.data as string) as XstockEvidenceState
  }
  return {
    read,
    async update(source, reducer) {
      // Migration may perform I/O, so finish it before acquiring the transaction lock.
      await read(source)
      const db = await database()
      const key = xstockSourceKey(source)
      db.exec('BEGIN IMMEDIATE')
      try {
        const row = db.prepare('SELECT data FROM xstock_evidence WHERE source = ?').get(key)!
        const next = reducer(JSON.parse(row.data as string) as XstockEvidenceState)
        db.prepare('UPDATE xstock_evidence SET data = ? WHERE source = ?').run(JSON.stringify(next), key)
        db.exec('COMMIT')
        // No fallible cleanup runs after COMMIT: rejection always denotes an aborted update.
      } catch (error) {
        try { db.exec('ROLLBACK') } catch { /* Preserve the transaction failure. */ }
        throw error
      }
    },
    async close() {
      // A failed open holds no connection, so there is nothing to release.
      const pending = opening
      opening = undefined
      const db = await pending?.catch(() => undefined)
      db?.close()
    },
  }
}

/**
 * Opens the CLI's explicitly configured multiplier authority and durable evidence store.
 * Database access is deferred until a source is read or updated; requires Node 22.13+ then.
 * @returns Reader shared across accounts by source identity, with close() to release the evidence
 *   database; performs no network requests at construction.
 * @throws When SHIELD_SWAP_XSTOCK_API_URL has not been configured.
 * @example
 * const xstocks = loadXstocks()
 * try { await xstocks.prepare(params) } finally { await xstocks.close() }
 */
export function loadXstocks(): XstockClient & { close(): Promise<void> } {
  const baseUrl = process.env.SHIELD_SWAP_XSTOCK_API_URL
  if (!baseUrl) throw new Error('Share support requires SHIELD_SWAP_XSTOCK_API_URL pointing to the trusted Wallet Services protocol v1 authority')
  const store = fileXstockEvidenceStore(join(STATE_ROOT, 'xstocks'))
  return Object.assign(new XstockClient({ baseUrl, store }), { close: () => store.close() })
}
