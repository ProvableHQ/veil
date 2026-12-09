import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { XstockClient, emptyXstockEvidenceState, xstockSourceKey, type XstockEvidenceStore, type XstockSource, type XstockEvidenceState } from '@provablehq/shield-swap-sdk'
import { STATE_ROOT } from './state-files.js'

/**
 * Opens transactional multiplier evidence shared across CLI accounts and processes.
 * Uses exclusive source locks and atomic, fsynced replacement files. A crashed lock is
 * never broken automatically because a slow writer may still own it. Construction
 * performs no filesystem operations; returned methods read and write shared state.
 * @param directory Storage root for all source networks and mints.
 * @returns Durable store compatible with the shared xStock reader.
 * Returned methods reject storage or locking failures; corrupt data never becomes empty evidence.
 * @example
 * const store = fileXstockEvidenceStore('/tmp/trader/xstocks')
 */
export function fileXstockEvidenceStore(directory: string): XstockEvidenceStore {
  const path = (source: XstockSource) => join(directory, createHash('sha256').update(xstockSourceKey(source)).digest('hex'))
  const read = async (source: XstockSource): Promise<XstockEvidenceState> => {
    try { return JSON.parse(await readFile(`${path(source)}.json`, 'utf8')) as XstockEvidenceState }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyXstockEvidenceState()
      throw error
    }
  }
  return {
    read,
    async update(source, reducer) {
      await mkdir(directory, { recursive: true, mode: 0o700 })
      const lockPath = `${path(source)}.lock`
      const deadline = Date.now() + 10000
      let lock: Awaited<ReturnType<typeof open>>
      // Serialize the full read/reduce/commit transaction, including other processes.
      while (true) {
        try { lock = await open(lockPath, 'wx', 0o600); break }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
          if (Date.now() >= deadline) throw new Error(`xStock evidence lock unavailable: ${lockPath}`)
          await new Promise((resolve) => setTimeout(resolve, 25))
        }
      }
      const temporary = `${path(source)}.${randomUUID()}.tmp`
      try {
        const next = reducer(await read(source))
        const file = await open(temporary, 'wx', 0o600)
        try { await file.writeFile(JSON.stringify(next)); await file.sync() }
        finally { await file.close() }
        await rename(temporary, `${path(source)}.json`)
        const dir = await open(directory, 'r')
        try { await dir.sync() } finally { await dir.close() }
      } finally {
        await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error })
        await lock.close()
        await unlink(lockPath)
      }
    },
  }
}

/**
 * Opens the CLI's explicitly configured multiplier authority and durable evidence store.
 * @returns Reader shared across accounts by source identity; performs no network requests at construction.
 * @throws When SHIELD_SWAP_XSTOCK_API_URL has not been configured.
 * @example
 * const xstocks = loadXstocks()
 */
export function loadXstocks(): XstockClient {
  const baseUrl = process.env.SHIELD_SWAP_XSTOCK_API_URL
  if (!baseUrl) throw new Error('Share support requires SHIELD_SWAP_XSTOCK_API_URL pointing to the trusted Wallet Services protocol v1 authority')
  return new XstockClient({ baseUrl, store: fileXstockEvidenceStore(join(STATE_ROOT, 'xstocks')) })
}
