import { mkdir, open, lstat } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'

/** SQLite's primary result code for a database locked by another connection. */
const SQLITE_BUSY = 5

/**
 * Opens a private SQLite database with durable commits and bounded writer contention.
 * Loads node:sqlite only when called; requires Node 22.13+. Creates parent directories
 * with mode 0700 and the database with mode 0600 before opening the connection. Waits up to
 * five seconds for another process that is creating the same database.
 * @param path Database filename; existing files must be regular and owner-accessible only.
 * @returns Open connection using WAL, FULL synchronization, and a five-second busy timeout.
 * @throws When SQLite is unavailable, file permissions are unsafe, or opening the database fails.
 * @example
 * const db = await openPrivateDatabase('.shield-swap/xstocks/evidence.sqlite')
 */
export async function openPrivateDatabase(path: string): Promise<DatabaseSync> {
  const { DatabaseSync } = await import('node:sqlite').catch((cause: unknown) => {
    throw new Error('SQLite storage requires Node 22.13 or newer', { cause })
  })
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  try { const file = await open(path, 'wx', 0o600); await file.close() }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  const metadata = await lstat(path)
  if (!metadata.isFile() || metadata.isSymbolicLink() || (metadata.mode & 0o077) !== 0) {
    throw new Error('SQLite database must be a regular file with mode 0600')
  }
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    // Switching a new database to WAL takes an exclusive lock, and SQLite reports contention
    // for it immediately instead of waiting out busy_timeout. Two processes creating the
    // database together would fail one of them, so retry within the same five-second bound.
    const deadline = Date.now() + 5000
    for (;;) {
      try { db.exec('PRAGMA journal_mode = WAL'); break }
      catch (error) {
        // Mask to the primary code so extended busy codes such as SQLITE_BUSY_RECOVERY also retry.
        if ((((error as { errcode?: number }).errcode ?? 0) & 0xff) !== SQLITE_BUSY || Date.now() >= deadline) throw error
        await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40))
      }
    }
    db.exec('PRAGMA synchronous = FULL')
    return db
  } catch (error) { db.close(); throw error }
}
