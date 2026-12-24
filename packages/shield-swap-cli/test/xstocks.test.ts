import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { xstockSourceKey } from '@provablehq/shield-swap-sdk'
import { binding, observation, setup, extend, token } from '../../dex-utils/test/xstock/fixtures.js'
import { fileXstockEvidenceStore } from '../src/xstocks.js'

const exec = promisify(execFile)
const directories: string[] = []
const stores: ReturnType<typeof fileXstockEvidenceStore>[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(stores.splice(0).map(store => store.close()))
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})
const source = { sourceNetwork: 'mainnet-beta' as const, sourceMint: binding.sourceMint }
async function directory() {
  const value = await mkdtemp(join(tmpdir(), 'veil-xstock-'))
  directories.push(value)
  return value
}
function openStore(path: string) {
  const store = fileXstockEvidenceStore(path)
  stores.push(store)
  return store
}

describe('CLI transactional multiplier evidence', () => {
  it('serializes read/reduce/write across independently opened stores', async () => {
    const path = await directory()
    const a = openStore(path)
    const b = openStore(path)
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).update(source, state => ({ ...state, revision: state.revision + 1 }))))
    expect((await a.read(source)).revision).toBe(20)
  })
  it('serializes writers in separate processes without losing revisions', async () => {
    const path = await directory()
    const url = new URL('../src/xstocks.ts', import.meta.url).href
    const script = `import { fileXstockEvidenceStore } from ${JSON.stringify(url)};
      const store = fileXstockEvidenceStore(process.argv[1]);
      const source = ${JSON.stringify(source)};
      try { for (let i = 0; i < 25; i++) await store.update(source, state => ({ ...state, revision: state.revision + 1 })); }
      finally { await store.close(); }`
    await Promise.all([0, 1].map(() => exec(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script, path])))
    expect((await openStore(path).read(source)).revision).toBe(50)
  })
  it('rolls back reducer and storage failures, including a failure after the row changes', async () => {
    const path = await directory()
    const store = openStore(path)
    await store.update(source, state => ({ ...state, revision: 1 }))
    await expect(store.update(source, () => { throw new Error('rejected') })).rejects.toThrow('rejected')
    const db = new DatabaseSync(join(path, 'evidence.sqlite'))
    try {
      db.exec("CREATE TRIGGER reject_evidence AFTER UPDATE ON xstock_evidence BEGIN SELECT RAISE(ABORT, 'injected storage failure'); END")
      await expect(store.update(source, state => ({ ...state, revision: 2 }))).rejects.toThrow('injected storage failure')
      expect((await openStore(path).read(source)).revision).toBe(1)
      db.exec('DROP TRIGGER reject_evidence')
      await store.update(source, state => ({ ...state, revision: 2 }))
      expect((await store.read(source)).revision).toBe(2)
    } finally { db.close() }
  })
  it('rolls back a failed COMMIT and performs no cleanup that can reject an already committed update', async () => {
    const path = await directory()
    const store = openStore(path)
    await store.update(source, state => ({ ...state, revision: 1 }))
    const execute = DatabaseSync.prototype.exec
    const fault = vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (sql) {
      if (sql === 'COMMIT') throw new Error('injected commit failure')
      return execute.call(this, sql)
    })
    await expect(store.update(source, state => ({ ...state, revision: 2 }))).rejects.toThrow('injected commit failure')
    fault.mockRestore()
    expect((await openStore(path).read(source)).revision).toBe(1)
    await store.update(source, state => ({ ...state, revision: 2 }))
    expect((await store.read(source)).revision).toBe(2)
  })
  it('preserves legacy generations, revisions, and blocked slot floors through migration and reopen', async () => {
    const path = await directory()
    const legacy = join(path, `${createHash('sha256').update(xstockSourceKey(source)).digest('hex')}.json`)
    const state = { generation: 3, revision: 7, evidence: { status: 'blocked', observation: { ...observation, observedSlot: 200 } } }
    await writeFile(legacy, JSON.stringify(state))
    const store = openStore(path)
    expect(await store.read(source)).toEqual(state)
    await rm(legacy)
    await store.close()
    const reopened = openStore(path)
    expect(await reopened.read(source)).toEqual(state)
    const fixture = setup()
    const client = extend({ ...fixture.config, store: reopened })
    await expect(client.getXstockMultiplier({ token, forSigning: true })).rejects.toThrow(/regressed/)
    expect((await reopened.read(source)).evidence?.observation.observedSlot).toBe(200)
  })
  it('opens again after a transient failure and closes cleanly while an open is failing', async () => {
    const path = await directory()
    const store = openStore(path)
    const execute = DatabaseSync.prototype.exec
    let failures = 2
    const fault = vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (sql) {
      if (failures > 0) { failures--; throw new Error('injected open failure') }
      return execute.call(this, sql)
    })
    await expect(store.read(source)).rejects.toThrow('injected open failure')
    // close() during a failing open must not rethrow the open error.
    const failing = expect(store.read(source)).rejects.toThrow('injected open failure')
    await expect(store.close()).resolves.toBeUndefined()
    await failing
    fault.mockRestore()
    // The failures were not remembered: the same store opens and commits normally.
    await store.update(source, state => ({ ...state, revision: 1 }))
    expect((await store.read(source)).revision).toBe(1)
    await expect(store.close()).resolves.toBeUndefined()
  })
  it('refuses active legacy writers and corrupt stored JSON instead of returning empty evidence', async () => {
    const path = await directory()
    const stem = join(path, createHash('sha256').update(xstockSourceKey(source)).digest('hex'))
    await writeFile(`${stem}.lock`, '')
    const store = openStore(path)
    await expect(store.read(source)).rejects.toThrow(/Legacy.*lock/)
    await rm(`${stem}.lock`)
    await writeFile(`${stem}.json`, '{')
    await expect(store.read(source)).rejects.toThrow()
    await rm(`${stem}.json`)
    await store.update(source, state => ({ ...state, revision: 1 }))
    const db = new DatabaseSync(join(path, 'evidence.sqlite'))
    try { db.prepare('UPDATE xstock_evidence SET data = ?').run('{') } finally { db.close() }
    await expect(store.read(source)).rejects.toThrow()
  })
})
