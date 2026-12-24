import { createHash } from 'node:crypto'
import { readFile, lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { emptyXstockEvidenceState, xstockSourceKey, type XstockActionsConfig, type XstockEvidenceStore, type XstockSource, type XstockEvidenceState } from '@provablehq/shield-swap-sdk'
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
  const database = () => {
    if (opening) return opening
    const attempt = openPrivateDatabase(join(directory, 'evidence.sqlite')).then(db => {
      try {
        db.exec('CREATE TABLE IF NOT EXISTS xstock_evidence (source TEXT PRIMARY KEY, data TEXT NOT NULL)')
        return db
      } catch (error) { db.close(); throw error }
    })
    opening = attempt
    // Do not remember a failed open: a transient failure, such as lock contention past the
    // deadline, must not fail every later call. The next call starts a fresh attempt.
    attempt.catch(() => { if (opening === attempt) opening = undefined })
    return attempt
  }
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
      const pending = opening
      opening = undefined
      // A failed open left no connection to release, and its error already reached the caller.
      const db = await pending?.catch(() => undefined)
      db?.close()
    },
  }
}

const MISSING_AUTHORITY = 'Share support requires SHIELD_SWAP_XSTOCK_API_URL pointing to the trusted Wallet Services protocol v1 authority'

/**
 * Reads the CLI's xStock authority configuration from the environment.
 * Passed to shieldSwapActions as `xstock` when the session is built. Database access is deferred
 * until a source is first read or updated, so configuring it costs nothing for raw-unit commands
 * and requires Node 22.13+ only once a share command runs.
 * @returns The authority origin with the durable evidence store shared across accounts, or
 *   undefined when SHIELD_SWAP_XSTOCK_API_URL is unset. Performs no network requests.
 * @example
 * const client = walletClient.extend(shieldSwapActions({ api: {}, xstock: xstockConfig() }))
 */
export function xstockConfig(): XstockActionsConfig | undefined {
  const baseUrl = process.env.SHIELD_SWAP_XSTOCK_API_URL
  return baseUrl ? { baseUrl, store: fileXstockEvidenceStore(join(STATE_ROOT, 'xstocks')) } : undefined
}

/**
 * Stops a share command early when no multiplier authority is configured.
 * Checks the environment only; contacts nothing.
 * @throws When SHIELD_SWAP_XSTOCK_API_URL has not been configured.
 * @example
 * requireXstockAuthority()
 */
export function requireXstockAuthority(): void {
  if (!process.env.SHIELD_SWAP_XSTOCK_API_URL) throw new Error(MISSING_AUTHORITY)
}
