import { describe, expect, it } from 'vitest'
import { XstockClient } from '../src/client.js'
import { XstockReadError } from '../src/errors.js'
import { setup, params, NOW, binding } from './fixtures.js'

describe('identity-bound share preparation', () => {
  it('keeps the original shares and sends the durable source floor on revalidation', async () => {
    const { client, fetch } = setup()
    const intent = await client.prepare(params)
    expect(intent.atomicAmount).toBe(80000000n)
    expect(intent.shares).toBe('1')
    expect((await client.revalidate(intent, params.spendableAtomic)).status).toBe('ready')
    const url = new URL(String(fetch.mock.calls.at(-1)![0]))
    expect(url.searchParams.get('minObservedSlot')).toBe('100')
    expect(url.searchParams.get('bindingId')).toBe(binding.bindingId)
  })
  it('requires reconfirmation on changed factors even when the rounded debit is unchanged', async () => {
    const { client, outcome } = setup()
    const intent = await client.prepare({ ...params, shares: '0.00000002' })
    outcome.observation = { ...outcome.observation, observedSlot: 101, current: '1.3' }
    const checked = await client.revalidate(intent, params.spendableAtomic)
    expect(checked.status).toBe('reconfirmation-required')
    expect(checked.prepared.atomicAmount).toBe(intent.atomicAmount)
  })
  it('recomputes from shares, and checks latest spendability', async () => {
    const { client, outcome } = setup()
    const intent = await client.prepare(params)
    outcome.observation = { ...outcome.observation, observedSlot: 101, current: '2' }
    const result = await client.revalidate(intent, params.spendableAtomic)
    expect(result.status).toBe('reconfirmation-required')
    expect(result.prepared.atomicAmount).toBe(50000000n)
    await expect(client.revalidate(result.prepared, 1n)).rejects.toThrow(/spendable/)
  })
  it('retains floors and blocks across independent clients sharing a source store', async () => {
    const { client, config, outcome } = setup()
    await client.prepare(params)
    outcome.status = 'blocked'
    outcome.observation = { ...outcome.observation, observedSlot: 101 }
    await expect(client.prepare(params)).rejects.toThrow(/activation-pending/)
    outcome.status = 'ready'
    outcome.observation = { ...outcome.observation, observedSlot: 100 }
    const otherAccountClient = new XstockClient(config)
    await expect(otherAccountClient.prepare(params)).rejects.toThrow(/regressed/)
    await expect(otherAccountClient.display(params.tokenKey, params.network)).rejects.toThrow(/activation-pending/)
  })
  it('rejects conflicting equal slots, fresh requests older than 30 seconds, and pending updates', async () => {
    const { client, outcome, setNow } = setup()
    await client.prepare(params)
    outcome.observation.current = '2'
    await expect(client.prepare(params)).rejects.toThrow(/invalid/)
    outcome.observation.current = '1.25'
    setNow(NOW + 31000)
    await expect(client.prepare(params)).rejects.toThrow(/invalid/)
    setNow(NOW)
    outcome.observation.pendingUpdate = { value: '2', effectiveAt: NOW / 1000 + 30 }
    outcome.observation.observedSlot++
    await expect(client.prepare(params)).rejects.toThrow(/activation-pending/)
  })
  it('permits display without persistence but rejects preparation and unknown identity', async () => {
    const { config } = setup()
    const client = new XstockClient({ ...config, store: undefined })
    expect((await client.display(params.tokenKey, params.network)).observation.current).toBe('1.25')
    await expect(client.prepare(params)).rejects.toThrow(/persistence-required/)
    await expect(client.display(params.tokenKey, 'testnet')).rejects.toThrow(/unsupported/)
  })
  it('does not expose observations when persistence rejects a write or rolls back', async () => {
    const { config } = setup()
    const client = new XstockClient({ ...config, store: { read: config.store.read, update: async () => { throw new Error('disk failed') } } })
    await expect(client.display(params.tokenKey, params.network)).rejects.toThrow()
    await expect(client.prepare(params)).rejects.toThrow()
  })
  it('does not accept a forged or copied share review', async () => {
    const { client } = setup()
    const intent = await client.prepare(params)
    await expect(client.revalidate({ ...intent }, params.spendableAtomic)).rejects.toThrow(/originate/)
  })
  it('rejects a fresh response bound to a different requested token', async () => {
    const { config } = setup()
    const original = config.fetch
    config.fetch = async (input, init) => {
      const response = await original(input, init)
      const body = await response.json() as any
      if (String(input).includes('/observation?')) body.data.tokenKey = 'other.aleo/0'
      return new Response(JSON.stringify(body))
    }
    await expect(new XstockClient(config).prepare(params)).rejects.toThrow()
  })
  it.each([
    ['a malformed body', async () => new Response(JSON.stringify({ data: { unexpected: true } })), 'invalid'],
    ['invalid JSON', async () => new Response('{not json'), 'invalid'],
    ['a transport failure', async () => { throw new TypeError('fetch failed') }, 'unavailable'],
  ] as const)('reports %s as an XstockReadError', async (_, fetch, reason) => {
    const { config } = setup()
    const client = new XstockClient({ ...config, fetch: fetch as typeof globalThis.fetch })
    await expect(client.display(params.tokenKey, params.network)).rejects.toMatchObject({ name: 'XstockReadError' })
    await expect(client.prepare(params)).rejects.toBeInstanceOf(XstockReadError)
    // Registry loading already maps its own failures; observation requests must carry a reason too.
    const observationOnly = new XstockClient({ ...config, fetch: (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes('/registry') ? config.fetch(input, init) : fetch()) as typeof globalThis.fetch })
    await expect(observationOnly.prepare(params)).rejects.toMatchObject({ reason })
  })
  it('rejects persisted rollback and recovery generation changes after review', async () => {
    const { config } = setup()
    let lost = false
    const store = { read: async (source: any) => lost ? { generation: 0, revision: 0, evidence: null } : config.store.read(source), update: config.store.update }
    const client = new XstockClient({ ...config, store })
    const intent = await client.prepare(params)
    lost = true
    await expect(client.revalidate(intent, params.spendableAtomic)).rejects.toThrow(/invalid/)
  })

})
