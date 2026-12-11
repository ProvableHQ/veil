import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient, executeContract } from '@provablehq/veil-core'
import { XstockMultiplierChangedError } from '@provablehq/dex-utils/xstock'
import { shieldSwapActions } from '../../../src/decorators/shieldSwapActions.js'
import { ApiClient } from '../../../src/api/client.js'
import { programToTokenId, clearRouteCache } from '../../../src/utils/routing.js'
import { quote } from '../../../src/actions/swap/quote.js'
import { setup as authority, NOW, binding } from '../../../../dex-utils/test/xstock/fixtures.js'

vi.mock('@provablehq/veil-core', async (original) => ({
  ...await original<typeof import('@provablehq/veil-core')>(),
  executeContract: vi.fn(), writeContract: vi.fn(),
}))

const nvdax = { address: programToTokenId('nvdax'), symbol: 'NVDAx', decimals: 8, underlying_program: 'shield_arc22_nvdax.aleo' }
const usdc = { address: programToTokenId('usdc'), symbol: 'USDCx', decimals: 6 }
const slot = '{ tick: 0i32, tick_spacing: 60u32, sqrt_price: { hi: 1u128, lo: 0u128 }, fee_protocol: 0u8, liquidity: 1000000u128, fee_growth_global0_x_128: { hi: 0u128, lo: 0u128 }, fee_growth_global1_x_128: { hi: 0u128, lo: 0u128 }, max_liquidity_per_tick: 1u128, protocol_fees0: 0u128, protocol_fees1: 0u128, next_init_below: -60i32, next_init_above: 60i32 }'
const execution = { tokenRecord: '{ owner: aleo1me.private, amount: 500000000u128.private, _nonce: 1group.public }', blindedIdentity: { blindingFactor: '111field', blindedAddress: 'aleo1t08epjqqv8h7jpuy2m2cxm80zy2pcy5c4f3m82hnac4sjmdrjyysvx3s2h' }, nonce: 42n, proofs: ['[proof, proof]'] as const }
const share = { from: 'NVDAx', to: 'USDCx', amountIn: { shares: '1' } }

/** Builds a mainnet DEX client over the shared authority fixture; `configured: false` omits xStock wiring. */
function setup(options: { configured?: boolean; tokens?: unknown[]; underlying?: string } = {}) {
  const source = authority()
  const request = vi.fn(async ({ method, params }: any) => {
    if (method === 'getLatestHeight' || method === 'getBlockNumber') return 1000n
    if (method === 'getProgram') return `program ${params.programId};\n`
    if (params.mapping === 'slots') return slot
    // The on-chain wrapper relationship names the program whose records the swap spends.
    if (params.mapping === 'from_wrapper_token_id') return params.key === nvdax.address ? programToTokenId(options.underlying ?? 'shield_arc22_nvdax') : null
    if (params.mapping === 'pools') return `{ token0: ${nvdax.address}, token1: ${usdc.address}, fee: 30u16, enabled: true }`
    return null
  })
  const api = new ApiClient({ baseUrl: 'https://dex.invalid' })
  vi.spyOn(api, 'getTokens').mockResolvedValue({ data: options.tokens ?? [nvdax, usdc] } as any)
  const route = vi.spyOn(api, 'getRoute').mockResolvedValue({ data: { token_in: nvdax.address, token_out: usdc.address, estimated_amount_out: '1.5', protocol_revision: 1, hops: [{ pool_key: '1field', token_in: nvdax.address, token_out: usdc.address }] } } as any)
  const client = createClient({
    transport: { config: { type: 'test', key: 'test', name: 'test', network: 'mainnet', request }, request },
    account: { type: 'local', address: 'aleo1rhgdu77hgyqd3xjj8ucu3jj9r2krwz6mnzyd80gncr5fxcwlh5rsvzp9px', viewKey: 'unused' } as any,
  }).extend(shieldSwapActions({ api, ...(options.configured === false ? {} : { xstock: source.config }) }))
  // Counts signing-grade authority reads, which is what a re-check performs.
  const checks = () => source.fetch.mock.calls.filter(([input]) => String(input).includes('/observation?')).length
  const bump = (current: string) => { source.outcome.observation = { ...source.outcome.observation, observedSlot: source.outcome.observation.observedSlot + 1, current } }
  return { client, api, route, checks, bump, source }
}

beforeEach(() => {
  clearRouteCache()
  // The authority fixture's observations are timestamped at NOW; share math checks them against the clock.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.mocked(executeContract).mockReset().mockResolvedValue({ transactionId: 'at1tx', transitions: [], outputs: ['777field'] } as any)
})
afterEach(() => { vi.useRealTimers() })

describe('quote with xStock shares', () => {
  it('converts shares once with a signing-grade reading and keeps every other amount raw', async () => {
    const { client, route, checks } = setup()
    const offer = await client.quote(share)
    expect(offer.amountIn).toBe(80000000n)
    expect(offer.expectedOut).toBe(1500000n)
    expect(offer.minOut).toBe(1492500n)
    expect(offer.xstockShares).toMatchObject({ shares: '1', multiplier: { value: '1.25', token: binding.tokenKey, network: 'mainnet' } })
    expect(route).toHaveBeenCalledWith({ token_in: nvdax.address, token_out: usdc.address, amount_in: '0.8' })
    expect(checks()).toBe(1)
    // The quote is plain data and survives a JSON round trip apart from its bigint amounts.
    expect(JSON.parse(JSON.stringify(offer.xstockShares))).toEqual(offer.xstockShares)
  })
  it('leaves raw and decimal inputs untouched and never contacts the authority for them', async () => {
    const { client, source } = setup()
    const offer = await client.quote({ ...share, amountIn: '1' })
    expect(offer.amountIn).toBe(100000000n)
    expect(offer.xstockShares).toBeUndefined()
    expect((await client.quote({ ...share, amountIn: 5n })).xstock).toBeUndefined()
    expect(source.fetch).not.toHaveBeenCalled()
  })
  it('sizes the amount with a caller-supplied factor without reading the authority', async () => {
    const { client, source } = setup()
    const offer = await client.quote({ ...share, amountIn: { shares: '1', multiplier: { value: '2', decimals: 8 } } })
    expect(offer.amountIn).toBe(50000000n)
    expect(offer.xstockShares).toEqual({ shares: '1', multiplier: { value: '2', decimals: 8 } })
    expect(source.fetch).not.toHaveBeenCalled()
  })
  it('accepts a reading the caller fetched by symbol and rejects one for another token', async () => {
    const { client } = setup()
    const multiplier = await client.getTokenXstockMultiplier({ token: 'NVDAx' })
    expect(multiplier.value).toBe('1.25')
    expect((await client.quote({ ...share, amountIn: { shares: '2', multiplier } })).amountIn).toBe(160000000n)
    await expect(client.quote({ ...share, amountIn: { shares: '2', multiplier: { ...multiplier, token: 'other.aleo/0' } } })).rejects.toThrow(/different token/)
  })
  it('requires configured authority wiring and never assumes factor one', async () => {
    const { client, route } = setup({ configured: false })
    await expect(client.quote(share)).rejects.toThrow(/No xStock authority configured/)
    await expect(client.getTokenXstockMultiplier({ token: 'NVDAx' })).rejects.toThrow(/No xStock authority configured/)
    expect(route).not.toHaveBeenCalled()
  })
  it('rejects a token without an underlying program, conflicting decimals, and dust before routing', async () => {
    const plain = setup({ tokens: [{ ...nvdax, underlying_program: undefined }, usdc] })
    await expect(plain.client.quote(share)).rejects.toThrow(/underlying token program/)
    const conflicting = setup({ tokens: [{ ...nvdax, decimals: 6 }, usdc] })
    await expect(conflicting.client.quote(share)).rejects.toThrow(/decimals conflict/)
    const { client, route } = setup()
    await expect(client.quote({ ...share, amountIn: { shares: '0.000000001' } })).rejects.toThrow(/u128 atomic debit/)
    await expect(client.quote({ ...share, amountIn: { shares: '0' } })).rejects.toThrow()
    expect(route).not.toHaveBeenCalled()
    expect(plain.route).not.toHaveBeenCalled()
    expect(conflicting.route).not.toHaveBeenCalled()
  })
  it('rejects a network switch during the multiplier read before requesting a route', async () => {
    const { client, api, route, source } = setup()
    const original = source.config.fetch
    const xstock = { ...source.config, fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await original(input, init)
      if (String(input).includes('/observation?')) client.transport.config.network = 'testnet'
      return response
    }) as typeof globalThis.fetch }
    const switching = createClient({ transport: client.transport }).extend(shieldSwapActions({ api, xstock }))
    await expect(switching.quote(share)).rejects.toThrow(/network or API origin changed/)
    expect(route).not.toHaveBeenCalled()
  })
  it('rejects an untyped amount before any lookup or authority read', async () => {
    const { client, api, source } = setup()
    for (const amountIn of [1, null, {}, { shares: 1 }]) {
      await expect(client.quote({ ...share, amountIn: amountIn as never })).rejects.toThrow(/amountIn must be/)
    }
    expect(api.getTokens).not.toHaveBeenCalled()
    expect(source.fetch).not.toHaveBeenCalled()
  })
  it('works standalone with explicit api and xstock wiring', async () => {
    const { client, api } = setup()
    const bare = createClient({ transport: client.transport })
    const offer = await quote(bare, { ...share, api, xstock: client.xstock })
    expect(offer.amountIn).toBe(80000000n)
  })
})

describe('swap from a share quote', () => {
  it('re-checks the multiplier before proving and again before broadcast', async () => {
    const { client, checks } = setup()
    const offer = await client.quote(share)
    const seen: string[] = []
    vi.mocked(executeContract).mockImplementation(async (_client, params: any) => {
      // Stand in for core: proving finished, the prepared checkpoint runs before any send.
      expect(checks()).toBe(2)
      await params.onProgress({ type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} })
      // Once ahead of the caller's handler and once after it returns.
      expect(checks()).toBe(4)
      return { transactionId: 'at1tx', transitions: [], outputs: ['777field'] } as any
    })
    const handle = await client.swap({ quote: offer, ...execution, onProgress: (event) => { seen.push(event.type) } })
    expect(handle.amountIn).toBe(80000000n)
    expect(executeContract).toHaveBeenCalledOnce()
    // The caller's own checkpoint still runs, after the multiplier check.
    expect(seen).toEqual(['transaction-prepared'])
  })
  it('refuses to prove when the multiplier changed after the quote', async () => {
    const { client, bump } = setup()
    const offer = await client.quote(share)
    bump('1.3')
    const error = await client.swap({ quote: offer, ...execution }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(XstockMultiplierChangedError)
    expect(error).toMatchObject({ previous: '1.25', latest: { value: '1.3' } })
    expect(executeContract).not.toHaveBeenCalled()
  })
  it('vetoes the prepared transaction when the multiplier changes during proving', async () => {
    const { client, bump } = setup()
    const offer = await client.quote(share)
    let broadcast = false
    vi.mocked(executeContract).mockImplementation(async (_client, params: any) => {
      bump('2')
      await params.onProgress({ type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} })
      broadcast = true
      return { transactionId: 'at1tx', transitions: [], outputs: ['777field'] } as any
    })
    await expect(client.swap({ quote: offer, ...execution })).rejects.toBeInstanceOf(XstockMultiplierChangedError)
    expect(broadcast).toBe(false)
  })
  it('requires review on a changed factor even when the rounded debit is unchanged', async () => {
    const { client, bump } = setup()
    const offer = await client.quote({ ...share, amountIn: { shares: '0.00000002' } })
    expect(offer.amountIn).toBe(1n)
    bump('1.3')
    await expect(client.swap({ quote: offer, ...execution })).rejects.toBeInstanceOf(XstockMultiplierChangedError)
  })
  it('confirms a caller-supplied factor against the authority before proving', async () => {
    const { client, checks } = setup()
    const matching = await client.quote({ ...share, amountIn: { shares: '1', multiplier: { value: '1.25', decimals: 8 } } })
    await client.swap({ quote: matching, ...execution })
    expect(checks()).toBe(1)
    const stale = await client.quote({ ...share, amountIn: { shares: '1', multiplier: { value: '2', decimals: 8 } } })
    await expect(client.swap({ quote: stale, ...execution })).rejects.toBeInstanceOf(XstockMultiplierChangedError)
    expect(executeContract).toHaveBeenCalledOnce()
  })
  it('rejects a quote whose raw amount no longer matches its shares', async () => {
    const { client } = setup()
    const offer = await client.quote(share)
    await expect(client.swap({ quote: { ...offer, amountIn: 90000000n }, ...execution })).rejects.toThrow(/does not match its shares/)
    await expect(client.swap({ quote: { ...offer, xstockShares: { ...offer.xstockShares!, shares: '2' } }, ...execution })).rejects.toThrow(/does not match its shares/)
    expect(executeContract).not.toHaveBeenCalled()
  })
  it('rejects a quote whose input token spends a different program than its shares were sized for', async () => {
    const { client, checks } = setup({ underlying: 'shield_arc22_other' })
    const offer = await client.quote(share)
    await expect(client.swap({ quote: offer, ...execution })).rejects.toThrow(/does not match the program its xStock shares were sized for/)
    // Refused before spending an authority request or proving.
    expect(checks()).toBe(1)
    expect(executeContract).not.toHaveBeenCalled()
  })
  it('stops on a pending issuer update rather than swapping across it', async () => {
    const { client, source } = setup()
    const offer = await client.quote(share)
    source.outcome.observation = { ...source.outcome.observation, observedSlot: 101, pendingUpdate: { value: '2', effectiveAt: NOW / 1000 + 30 } }
    await expect(client.swap({ quote: offer, ...execution })).rejects.toMatchObject({ reason: 'activation-pending' })
    expect(executeContract).not.toHaveBeenCalled()
  })
  it('does not contact the authority for a raw quote', async () => {
    const { client, source } = setup()
    const offer = await client.quote({ ...share, amountIn: 80000000n })
    await client.swap({ quote: offer, ...execution })
    expect(source.fetch).not.toHaveBeenCalled()
    expect(vi.mocked(executeContract).mock.calls[0]![1].onProgress).toBeUndefined()
  })
})
