import { mkdir, open, lstat } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'

/**
 * Opens a private SQLite database with durable commits and bounded writer contention.
 * Loads node:sqlite only when called; requires Node 22.13+. Creates parent directories
 * with mode 0700 and the database with mode 0600 before opening the connection.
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
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;')
    return db
  } catch (error) { db.close(); throw error }
}
