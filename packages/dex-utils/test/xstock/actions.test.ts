import { describe, expect, it } from 'vitest'
import { getXstockMultiplier } from '../../src/xstock/actions/getXstockMultiplier.js'
import { checkXstockMultiplier } from '../../src/xstock/actions/checkXstockMultiplier.js'
import { XstockReadError } from '../../src/xstock/errors.js'
import { setup, extend, transportClient, token, NOW, binding } from './fixtures.js'

const signing = { token, forSigning: true }

describe('getXstockMultiplier', () => {
  it('returns a plain reading whose network and token come from the client and registry', async () => {
    const { client } = setup()
    const display = await client.getXstockMultiplier({ token })
    expect(display).toMatchObject({ network: 'mainnet', token: binding.tokenKey, bindingId: binding.bindingId, decimals: 8, value: '1.25', sourceMint: binding.sourceMint })
    // A program id and an explicit index name the same token.
    expect(await client.getXstockMultiplier({ token: binding.tokenKey })).toEqual(display)
    expect(JSON.parse(JSON.stringify(display))).toEqual(display)
  })
  it('reads the network from the transport on every call', async () => {
    const { config } = setup()
    const base = transportClient('testnet')
    const client = { ...base, xstock: extend(config).xstock }
    // Protocol v1 has no testnet bindings, and absence never means an ordinary token.
    await expect(getXstockMultiplier(client, { token })).rejects.toMatchObject({ reason: 'unsupported' })
    base.transport.config.network = 'mainnet'
    expect((await getXstockMultiplier(client, { token })).value).toBe('1.25')
    base.transport.config.network = 'devnet'
    await expect(getXstockMultiplier(client, { token })).rejects.toThrow(/mainnet or testnet/)
  })
  it('requires configured authority wiring and a canonical token program', async () => {
    const { client } = setup()
    await expect(getXstockMultiplier(transportClient(), { token })).rejects.toThrow(/xstockActions/)
    expect((await getXstockMultiplier(transportClient(), { token, xstock: client.xstock })).value).toBe('1.25')
    await expect(client.getXstockMultiplier({ token: 'NVDAx' })).rejects.toThrow(/token program/)
  })
  it('permits display without a durable store but refuses signing-grade readings', async () => {
    const { config } = setup()
    const client = extend({ ...config, store: undefined })
    expect((await client.getXstockMultiplier({ token })).value).toBe('1.25')
    await expect(client.getXstockMultiplier(signing)).rejects.toMatchObject({ reason: 'persistence-required' })
  })
  it('sends the durable source floor on signing-grade reads', async () => {
    const { client, fetch } = setup()
    await client.getXstockMultiplier(signing)
    await client.getXstockMultiplier(signing)
    const url = new URL(String(fetch.mock.calls.at(-1)![0]))
    expect(url.searchParams.get('minObservedSlot')).toBe('100')
    expect(url.searchParams.get('bindingId')).toBe(binding.bindingId)
  })
  it('retains floors and blocks across independent decorators sharing a source store', async () => {
    const { client, config, outcome } = setup()
    await client.getXstockMultiplier(signing)
    outcome.status = 'blocked'
    outcome.observation = { ...outcome.observation, observedSlot: 101 }
    await expect(client.getXstockMultiplier(signing)).rejects.toThrow(/activation-pending/)
    outcome.status = 'ready'
    outcome.observation = { ...outcome.observation, observedSlot: 100 }
    const other = extend(config)
    await expect(other.getXstockMultiplier(signing)).rejects.toThrow(/regressed/)
    await expect(other.getXstockMultiplier({ token })).rejects.toThrow(/activation-pending/)
  })
  it('rejects conflicting equal slots, signing reads older than 30 seconds, and pending updates', async () => {
    const { client, outcome, setNow } = setup()
    await client.getXstockMultiplier(signing)
    outcome.observation.current = '2'
    await expect(client.getXstockMultiplier(signing)).rejects.toThrow(/invalid/)
    outcome.observation.current = '1.25'
    setNow(NOW + 31000)
    await expect(client.getXstockMultiplier(signing)).rejects.toThrow(/invalid/)
    setNow(NOW)
    outcome.observation.pendingUpdate = { value: '2', effectiveAt: NOW / 1000 + 30 }
    outcome.observation.observedSlot++
    await expect(client.getXstockMultiplier(signing)).rejects.toThrow(/activation-pending/)
  })
  it('does not expose a reading when persistence rejects a write', async () => {
    const { config } = setup()
    const client = extend({ ...config, store: { read: config.store.read, update: async () => { throw new Error('disk failed') } } })
    await expect(client.getXstockMultiplier({ token })).rejects.toBeInstanceOf(XstockReadError)
    await expect(client.getXstockMultiplier(signing)).rejects.toBeInstanceOf(XstockReadError)
  })
  it('rejects a fresh response bound to a different requested token', async () => {
    const { config } = setup()
    const original = config.fetch
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await original(input, init)
      const body = await response.json() as any
      if (String(input).includes('/observation?')) body.data.tokenKey = 'other.aleo/0'
      return new Response(JSON.stringify(body))
    }) as typeof globalThis.fetch
    // The response schema itself rejects a result that disagrees with its declared identity.
    await expect(extend({ ...config, fetch }).getXstockMultiplier(signing)).rejects.toMatchObject({ reason: 'invalid' })
  })
  it.each([
    ['a malformed body', async () => new Response(JSON.stringify({ data: { unexpected: true } })), 'invalid'],
    ['invalid JSON', async () => new Response('{not json'), 'invalid'],
    ['a transport failure', async () => { throw new TypeError('fetch failed') }, 'unavailable'],
  ] as const)('reports %s as an XstockReadError', async (_, fetch, reason) => {
    const { config } = setup()
    const broken = extend({ ...config, fetch: fetch as typeof globalThis.fetch })
    await expect(broken.getXstockMultiplier({ token })).rejects.toMatchObject({ name: 'XstockReadError' })
    await expect(broken.getXstockMultiplier(signing)).rejects.toBeInstanceOf(XstockReadError)
    // Registry loading already maps its own failures; observation requests must carry a reason too.
    const observationOnly = extend({ ...config, fetch: (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes('/registry') ? config.fetch(input, init) : fetch()) as typeof globalThis.fetch })
    await expect(observationOnly.getXstockMultiplier(signing)).rejects.toMatchObject({ reason })
    await expect(observationOnly.getXstockMultiplier({ token })).rejects.toMatchObject({ reason })
  })
})

describe('checkXstockMultiplier', () => {
  it('confirms an unchanged reading and carries its slot floor', async () => {
    const { client, fetch, outcome } = setup()
    const reading = await client.getXstockMultiplier(signing)
    outcome.observation = { ...outcome.observation, observedSlot: 105 }
    const { current, latest } = await client.checkXstockMultiplier({ multiplier: reading })
    expect(current).toBe(true)
    expect(latest.observedSlot).toBe(105)
    await client.checkXstockMultiplier({ multiplier: latest })
    expect(new URL(String(fetch.mock.calls.at(-1)![0])).searchParams.get('minObservedSlot')).toBe('105')
  })
  it('reports a changed factor with the latest reading instead of throwing', async () => {
    const { client, outcome } = setup()
    const reading = await client.getXstockMultiplier(signing)
    outcome.observation = { ...outcome.observation, observedSlot: 101, current: '1.3' }
    const { current, latest } = await client.checkXstockMultiplier({ multiplier: reading })
    expect(current).toBe(false)
    expect(latest.value).toBe('1.3')
  })
  it('accepts a reading that was serialized and revived in another process', async () => {
    const { client, config } = setup()
    const revived = JSON.parse(JSON.stringify(await client.getXstockMultiplier(signing)))
    expect((await extend(config).checkXstockMultiplier({ multiplier: revived })).current).toBe(true)
  })
  it('checks a caller-sourced factor by token and ignores trailing zeros', async () => {
    const { client } = setup()
    expect((await client.checkXstockMultiplier({ token, multiplier: { value: '1.250', decimals: 8 } })).current).toBe(true)
    expect((await client.checkXstockMultiplier({ token, multiplier: { value: '1.26', decimals: 8 } })).current).toBe(false)
    expect((await client.checkXstockMultiplier({ token, multiplier: { value: '1.25', decimals: 6 } })).current).toBe(false)
    await expect(client.checkXstockMultiplier({ multiplier: { value: '1.25', decimals: 8 } })).rejects.toThrow(/requires token/)
  })
  it('rejects a reading from another network, a tampered reading, and a missing store', async () => {
    const { client, config } = setup()
    const reading = await client.getXstockMultiplier(signing)
    await expect(checkXstockMultiplier(transportClient('testnet'), { multiplier: reading, xstock: client.xstock })).rejects.toMatchObject({ reason: 'network-mismatch' })
    await expect(client.checkXstockMultiplier({ multiplier: { ...reading, bindingId: 'f'.repeat(64) } })).rejects.toMatchObject({ reason: 'binding-changed' })
    await expect(client.checkXstockMultiplier({ multiplier: { ...reading, validUntil: reading.observedAt + 601 } })).rejects.toMatchObject({ reason: 'invalid' })
    await expect(extend({ ...config, store: undefined }).checkXstockMultiplier({ multiplier: reading })).rejects.toMatchObject({ reason: 'persistence-required' })
  })
  it('rejects persisted rollback and recovery generation changes after review', async () => {
    const { config } = setup()
    let lost = false
    const store = { read: async (source: any) => lost ? { generation: 0, revision: 0, evidence: null } : config.store.read(source), update: config.store.update }
    const client = extend({ ...config, store })
    const reading = await client.getXstockMultiplier(signing)
    lost = true
    await expect(client.checkXstockMultiplier({ multiplier: reading })).rejects.toThrow(/invalid/)
  })
})
