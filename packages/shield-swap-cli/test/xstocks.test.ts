import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileXstockEvidenceStore } from '../src/xstocks.js'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))) })
const source = { sourceNetwork: 'mainnet-beta' as const, sourceMint: 'A'.repeat(32) }

describe('CLI durable multiplier evidence', () => {
  it('serializes concurrent transactions across independently opened stores', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'veil-xstock-'))
    directories.push(directory)
    const a = fileXstockEvidenceStore(directory)
    const b = fileXstockEvidenceStore(directory)
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).update(source, (state) => ({ ...state, revision: state.revision + 1 }))))
    expect((await a.read(source)).revision).toBe(20)
    expect((await readdir(directory)).filter((path) => path.endsWith('.lock'))).toEqual([])
  })
  it('keeps rejected transactions unchanged and does not treat corrupt files as missing', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'veil-xstock-'))
    directories.push(directory)
    const store = fileXstockEvidenceStore(directory)
    await store.update(source, (state) => ({ ...state, revision: 1 }))
    await expect(store.update(source, () => { throw new Error('rejected') })).rejects.toThrow('rejected')
    expect((await store.read(source)).revision).toBe(1)
    const file = (await readdir(directory)).find((path) => path.endsWith('.json'))!
    expect(JSON.parse(await readFile(join(directory, file), 'utf8')).revision).toBe(1)
    await writeFile(join(directory, file), '{')
    await expect(store.read(source)).rejects.toThrow()
  })
})
