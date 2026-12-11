import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { XstockMultiplierChangedError, xstockSharesToToken } from '@provablehq/dex-utils/xstock'
import { quote } from '../../src/actions/quote.js'
import { prepare } from '../../src/actions/prepare.js'
import { execute } from '../../src/actions/execute.js'
import { recover } from '../../src/actions/recover.js'
import { resume } from '../../src/actions/resume.js'
import { createBridgeCheckpoint } from '../../src/actions/createBridgeCheckpoint.js'
import { createBridgeClient } from '../../src/clients/createBridgeClient.js'
import { createAleoClient } from '../../src/connections/aleo.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import * as aleoHyperlane from '../../src/protocols/hyperlane/aleo.js'
import * as solanaHyperlane from '../../src/protocols/hyperlane/solana.js'
import { formatDecimalAmount } from '../../src/utils/units.js'
import { setup, binding, transportClient, token, NOW } from '../../../dex-utils/test/xstock/fixtures.js'

// Pricing and pause reads are covered by their own suites; stub them so these tests isolate share handling.
vi.mock('../../src/protocols/hyperlane/aleo.js', async (original) => ({
  ...await original<typeof import('../../src/protocols/hyperlane/aleo.js')>(), execute: vi.fn(), quote: vi.fn(),
}))
vi.mock('../../src/protocols/hyperlane/solana.js', async (original) => ({
  ...await original<typeof import('../../src/protocols/hyperlane/solana.js')>(), quote: vi.fn(),
}))
vi.mock('../../src/actions/getRouteStatus.js', () => ({ getRouteStatus: async () => ({ paused: false, flags: [] }) }))
vi.mock('../../src/actions/internal/readDestinationBalance.js', () => ({ readDestinationBalance: async () => undefined }))

const registry = DEFAULT_BRIDGE_REGISTRY
const solana = { chain: 'solana', asset: 'nvdax' }
const aleo = { chain: 'aleo', asset: 'nvdax' }
const recipient = `aleo1${'a'.repeat(58)}`
const inbound = { source: solana, destination: aleo, recipient }
const outbound = { source: aleo, destination: solana, recipient: binding.sourceMint }
const oneShare = { shares: '1' }
const solanaClient = { family: 'solana', publicClient: {} } as any

/** Builds bridge chain clients over the shared authority fixture; the Aleo client carries the xStock wiring. */
function bridge() {
  const authority = setup()
  const wallet = { executeTransaction: vi.fn() }
  const clients = { aleo: createAleoClient({ publicClient: authority.client as any, account: wallet as any }), solana: solanaClient }
  const bump = (current: string) => { authority.outcome.observation = { ...authority.outcome.observation, observedSlot: authority.outcome.observation.observedSlot + 1, current } }
  // Counts signing-grade authority reads, which is what a recheck performs.
  const checks = () => authority.fetch.mock.calls.filter(([input]) => String(input).includes('/observation?')).length
  return { authority, clients, wallet, bump, checks }
}

beforeEach(() => {
  // The authority fixture's observations are timestamped at NOW; share math checks them against the clock.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.mocked(aleoHyperlane.execute).mockReset().mockResolvedValue({ transactionId: 'at1tx', receipt: { id: 'at1tx', protocol: 'hyperlane', status: 'SOURCE_SUBMITTED', protocolState: {} } } as any)
  vi.mocked(aleoHyperlane.quote).mockReset().mockResolvedValue({ paymentMicrocredits: 1n } as any)
  vi.mocked(solanaHyperlane.quote).mockReset().mockResolvedValue({ totalLamports: 1n } as any)
})
afterEach(() => { vi.useRealTimers() })

describe('quote with a share amount', () => {
  it.each([inbound, outbound])('converts shares once and keeps protocol amounts raw in either direction (%#)', async (transfer) => {
    const { clients, checks } = bridge()
    const priced = await quote(registry, clients, { ...transfer, amount: oneShare })
    expect(priced.plan.amountIn).toBe('0.8')
    expect(priced.plan.xstockShares).toMatchObject({ shares: '1', multiplier: { value: '1.25', token: binding.tokenKey, network: 'mainnet' } })
    expect(priced.paused).toBe(false)
    expect(checks()).toBe(1)
    // The share data is plain and can be stored and handed back with the plan.
    expect(JSON.parse(JSON.stringify(priced.plan.xstockShares))).toEqual(priced.plan.xstockShares)
  })
  it('prices the plan that carries the share data', async () => {
    const { clients } = bridge()
    const priced = await quote(registry, clients, { ...inbound, amount: oneShare })
    expect(priced.kind).toBe('solana-hyperlane')
    expect(vi.mocked(solanaHyperlane.quote).mock.calls[0]![2].plan).toMatchObject({ amountIn: '0.8', xstockShares: { shares: '1' } })
  })
  it('leaves a raw amount untouched and never contacts the authority for it', async () => {
    const { clients, authority } = bridge()
    const priced = await quote(registry, clients, { ...inbound, amount: '0.8' })
    expect(priced.plan.amountIn).toBe('0.8')
    expect(priced.plan.xstockShares).toBeUndefined()
    expect(authority.fetch).not.toHaveBeenCalled()
  })
  it('sizes the amount with a caller-supplied factor without reading the authority', async () => {
    const { clients, authority } = bridge()
    const priced = await quote(registry, clients, { ...inbound, amount: { shares: '1', multiplier: { value: '2', decimals: 8 } } })
    expect(priced.plan.amountIn).toBe('0.5')
    expect(authority.fetch).not.toHaveBeenCalled()
  })
  it('rejects a symbol alias that names a different mint', async () => {
    const { clients } = bridge()
    const aliased = { ...registry, assets: registry.assets.map((asset) => asset.id === 'solana/nvdax' ? { ...asset, locator: { kind: 'solana-mint' as const, value: 'A'.repeat(32) } } : asset) }
    await expect(quote(aliased, clients, { ...inbound, amount: oneShare })).rejects.toThrow(/binding/)
  })
  it('requires configured authority wiring and never assumes factor one', async () => {
    const clients = { aleo: createAleoClient({ publicClient: transportClient() as any }), solana: solanaClient }
    await expect(quote(registry, clients, { ...inbound, amount: oneShare })).rejects.toThrow(/xStock authority/)
    expect(solanaHyperlane.quote).not.toHaveBeenCalled()
  })
  it('rejects an Aleo client on a different network than the route', async () => {
    const { authority } = bridge()
    const clients = { aleo: createAleoClient({ publicClient: transportClient('testnet') as any }), solana: solanaClient }
    await expect(quote(registry, clients, { ...inbound, amount: oneShare, xstock: authority.client.xstock })).rejects.toThrow(/network does not match/)
  })
  it('rejects an untyped amount and conflicting share inputs before any read', async () => {
    const { clients, authority } = bridge()
    for (const amount of [1, null, {}, { shares: 1 }]) {
      await expect(quote(registry, clients, { ...inbound, amount: amount as never })).rejects.toThrow(/amount must be/)
    }
    const xstockShares = { shares: '1', multiplier: { value: '1.25', decimals: 8 } }
    await expect(quote(registry, clients, { ...inbound, amount: oneShare, xstockShares })).rejects.toThrow(/not both/)
    expect(authority.fetch).not.toHaveBeenCalled()
  })
  it('uses the bridge client\'s configured authority', async () => {
    const { authority } = bridge()
    const client = createBridgeClient({ clients: { aleo: createAleoClient({ publicClient: transportClient() as any }), solana: solanaClient }, xstock: authority.config })
    expect((await client.quote({ ...inbound, amount: oneShare })).plan.amountIn).toBe('0.8')
  })
})

describe('prepare with share data', () => {
  it('carries share data that reproduces the amount and rejects data that does not', async () => {
    const { clients } = bridge()
    const { plan } = await quote(registry, clients, { ...inbound, amount: oneShare })
    expect(prepare(registry, { ...inbound, amount: plan.amountIn, xstockShares: plan.xstockShares }).xstockShares).toEqual(plan.xstockShares)
    expect(() => prepare(registry, { ...inbound, amount: '0.9', xstockShares: plan.xstockShares })).toThrow(/does not match its xStock shares/)
    expect(() => prepare(registry, { ...inbound, amount: plan.amountIn, xstockShares: { shares: '2', multiplier: plan.xstockShares!.multiplier } })).toThrow(/does not match its xStock shares/)
    expect(prepare(registry, { ...inbound, amount: '0.8' }).xstockShares).toBeUndefined()
  })
  it('builds a share plan without a quote from the shared action', async () => {
    const { authority } = bridge()
    const { amount, ...xstockShares } = await xstockSharesToToken(authority.client, { token, shares: '1' })
    const plan = prepare(registry, { ...inbound, amount: formatDecimalAmount(amount, 8), xstockShares })
    expect(plan).toMatchObject({ amountIn: '0.8', xstockShares: { shares: '1' } })
  })
})

describe('execute with a share plan', () => {
  const run = { skipRouteStatus: true, gasPaymentMicrocredits: 1n }
  it('re-checks the multiplier before the wallet and again before broadcast', async () => {
    const { clients, checks } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: oneShare })
    const seen: string[] = []
    vi.mocked(aleoHyperlane.execute).mockImplementation(async (_registry, _wallet, params: any) => {
      // Stand in for the protocol executor: proving finished, the prepared event precedes any send.
      expect(checks()).toBe(2)
      await params.onProgress({ type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} })
      // Once ahead of the caller's handler and once after it returns.
      expect(checks()).toBe(4)
      return { transactionId: 'at1tx', receipt: { id: 'at1tx', protocol: 'hyperlane', status: 'SOURCE_SUBMITTED', protocolState: {} } } as any
    })
    await execute(registry, clients, { plan, ...run, onProgress: (event) => { seen.push(event.type) } })
    expect(seen).toEqual(['transaction-prepared'])
  })
  it('refuses before any wallet interaction when the multiplier changed after planning', async () => {
    const { clients, bump } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: oneShare })
    bump('1.3')
    const error = await execute(registry, clients, { plan, ...run }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(XstockMultiplierChangedError)
    expect(error).toMatchObject({ previous: '1.25', latest: { value: '1.3' } })
    expect(aleoHyperlane.execute).not.toHaveBeenCalled()
  })
  it('vetoes the proved transaction when the multiplier changes during proving', async () => {
    const { clients, bump } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: oneShare })
    let broadcast = false
    vi.mocked(aleoHyperlane.execute).mockImplementation(async (_registry, _wallet, params: any) => {
      bump('2')
      await params.onProgress({ type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} })
      broadcast = true
      return {} as any
    })
    await expect(execute(registry, clients, { plan, ...run })).rejects.toBeInstanceOf(XstockMultiplierChangedError)
    expect(broadcast).toBe(false)
  })
  it('rejects a plan whose amount no longer matches its shares', async () => {
    const { clients } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: oneShare })
    await expect(execute(registry, clients, { plan: { ...plan, amountIn: '0.9' }, ...run })).rejects.toThrow(/does not match its xStock shares/)
    expect(aleoHyperlane.execute).not.toHaveBeenCalled()
  })
  it('executes the amount it confirmed when the caller mutates the plan during the authority read', async () => {
    const { clients, authority } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: oneShare })
    const read = authority.fetch.getMockImplementation()!
    authority.fetch.mockImplementation(async (input) => {
      plan.amountIn = '0.9'
      return read(input)
    })
    await execute(registry, clients, { plan, ...run })
    expect(vi.mocked(aleoHyperlane.execute).mock.calls[0]![2].plan.amountIn).toBe('0.8')
  })
  it('checks and executes the registry assets rather than the descriptors a plan carries', async () => {
    const { clients, authority } = bridge()
    const { plan } = await quote(registry, clients, { ...outbound, amount: { shares: '1', multiplier: { value: '1.25', decimals: 8 } } })
    const canonical = plan.sourceAsset
    const altered = { ...plan, sourceAsset: { ...canonical, privacy: { ...canonical.privacy!, program: 'other_xstock.aleo' } } }
    await execute(registry, clients, { plan: altered, ...run })
    // The authority is asked about the registry's token, and the executor receives the registry's asset.
    expect(authority.fetch.mock.calls.every(([input]) => !String(input).includes('other_xstock'))).toBe(true)
    expect(vi.mocked(aleoHyperlane.execute).mock.calls[0]![2].plan.sourceAsset).toEqual(canonical)
  })
  it('refuses another route that borrows an xStock program, mint, and multiplier', async () => {
    const { clients } = bridge()
    const nvdax = (await quote(registry, clients, { ...outbound, amount: oneShare })).plan
    const zec = prepare(registry, { source: { chain: 'aleo', asset: 'zec' }, destination: { chain: 'solana', asset: 'zec' }, recipient: binding.sourceMint, amount: '0.8' })
    // Keep the ZEC route and asset ids; replace only the editable descriptors and add NVDAx share data.
    const borrowed = {
      ...zec,
      sourceAsset: { ...zec.sourceAsset, privacy: nvdax.sourceAsset.privacy },
      destinationAsset: { ...zec.destinationAsset, locator: nvdax.destinationAsset.locator },
      xstockShares: nvdax.xstockShares,
    }
    await expect(execute(registry, clients, { plan: borrowed, ...run })).rejects.toThrow(/does not match the xStock binding/)
    expect(aleoHyperlane.execute).not.toHaveBeenCalled()
  })
  it('does not contact the authority for a raw plan', async () => {
    const { clients, authority } = bridge()
    await execute(registry, clients, { plan: prepare(registry, { ...outbound, amount: '0.8' }), ...run })
    expect(authority.fetch).not.toHaveBeenCalled()
    expect(vi.mocked(aleoHyperlane.execute).mock.calls[0]![2].onProgress).toBeUndefined()
  })
})

describe('resume with a share plan', () => {
  const prepared = JSON.stringify({ type: 'execute', id: 'at1tx', fee: {} })
  const day = 24 * 60 * 60 * 1000
  /** Saves a proved, unsent transfer as stored JSON, then recovers it over a node that records sends. */
  async function interrupted(amount: string | { shares: string }) {
    const fixture = bridge()
    const send = vi.fn(async () => 'at1tx')
    ;(fixture.clients.aleo.publicClient as any).request = send
    const { plan } = await quote(registry, fixture.clients, { ...outbound, amount })
    const checkpoint = JSON.parse(JSON.stringify(createBridgeCheckpoint(plan, {
      id: 'at1tx', protocol: 'hyperlane', status: 'SOURCE_SUBMISSION_PENDING',
      protocolState: { routeId: plan.route.id, preparedTransaction: prepared },
    })))
    // Move both clocks past the saved reading's validity window, as a real interruption would.
    const later = (current: string) => {
      const now = NOW + 2 * day
      fixture.authority.setNow(now)
      vi.setSystemTime(now)
      fixture.authority.outcome.observation = {
        ...fixture.authority.outcome.observation, current, observedSlot: 200,
        observedAt: now / 1000, evaluatedAt: now / 1000, validUntil: now / 1000 + 600,
      }
    }
    const progress = async () => {
      const recovered = await recover(registry, fixture.clients, fetch, { checkpoint })
      if (recovered.next !== 'resume') throw new Error(`expected a resumable transfer, got ${recovered.next}`)
      return recovered
    }
    return { ...fixture, send, checkpoint, later, progress }
  }
  it('carries the share input through the checkpoint and confirms it before rebroadcasting', async () => {
    const { clients, checks, send, checkpoint, later, progress } = await interrupted(oneShare)
    expect(checkpoint.intent.xstockShares).toMatchObject({ shares: '1', multiplier: { value: '1.25' } })
    later('1.25')
    const recovered = await progress()
    expect(recovered.plan.xstockShares).toMatchObject({ shares: '1' })
    const before = checks()
    const result = await resume(registry, clients, { progress: recovered, skipRouteStatus: true })
    expect(checks()).toBe(before + 1)
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ method: 'sendTransaction', params: { transaction: prepared } }))
    expect(result).toMatchObject({ kind: 'aleo-hyperlane', transactionId: 'at1tx' })
  })
  it('refuses to rebroadcast when the multiplier changed during the interruption', async () => {
    const { clients, send, later, progress } = await interrupted(oneShare)
    later('2')
    const error = await resume(registry, clients, { progress: await progress(), skipRouteStatus: true }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(XstockMultiplierChangedError)
    expect(error).toMatchObject({ previous: '1.25', latest: { value: '2' } })
    expect(send).not.toHaveBeenCalled()
  })
  it('rebroadcasts a raw transfer without contacting the authority', async () => {
    const { clients, authority, send, checkpoint, progress } = await interrupted('0.8')
    expect(checkpoint.intent.xstockShares).toBeUndefined()
    await resume(registry, clients, { progress: await progress(), skipRouteStatus: true })
    expect(authority.fetch).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledOnce()
  })
})
