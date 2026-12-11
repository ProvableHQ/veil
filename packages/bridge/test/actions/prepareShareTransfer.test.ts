import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { XstockMultiplierChangedError } from '@provablehq/dex-utils/xstock'
import { prepareShareTransfer } from '../../src/actions/prepareShareTransfer.js'
import { prepare } from '../../src/actions/prepare.js'
import { execute } from '../../src/actions/execute.js'
import { createBridgeClient } from '../../src/clients/createBridgeClient.js'
import { createAleoClient } from '../../src/connections/aleo.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import * as aleoHyperlane from '../../src/protocols/hyperlane/aleo.js'
import { setup, binding, transportClient, NOW } from '../../../dex-utils/test/xstock/fixtures.js'

vi.mock('../../src/protocols/hyperlane/aleo.js', async (original) => ({
  ...await original<typeof import('../../src/protocols/hyperlane/aleo.js')>(), execute: vi.fn(),
}))
vi.mock('../../src/actions/internal/readDestinationBalance.js', () => ({ readDestinationBalance: async () => undefined }))

const registry = DEFAULT_BRIDGE_REGISTRY
const solana = { chain: 'solana', asset: 'nvdax' }
const aleo = { chain: 'aleo', asset: 'nvdax' }
const recipient = `aleo1${'a'.repeat(58)}`
const inbound = { source: solana, destination: aleo, recipient }
const outbound = { source: aleo, destination: solana, recipient: binding.sourceMint }

/** Builds bridge chain clients over the shared authority fixture; the Aleo client carries the xStock wiring. */
function bridge() {
  const authority = setup()
  const wallet = { executeTransaction: vi.fn() }
  const clients = { aleo: createAleoClient({ publicClient: authority.client as any, account: wallet as any }) }
  const bump = (current: string) => { authority.outcome.observation = { ...authority.outcome.observation, observedSlot: authority.outcome.observation.observedSlot + 1, current } }
  // Counts signing-grade authority reads, which is what a re-check performs.
  const checks = () => authority.fetch.mock.calls.filter(([input]) => String(input).includes('/observation?')).length
  return { authority, clients, wallet, bump, checks }
}

beforeEach(() => {
  // The authority fixture's observations are timestamped at NOW; share math checks them against the clock.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.mocked(aleoHyperlane.execute).mockReset().mockResolvedValue({ transactionId: 'at1tx', receipt: { id: 'at1tx', protocol: 'hyperlane', status: 'SOURCE_SUBMITTED', protocolState: {} } } as any)
})
afterEach(() => { vi.useRealTimers() })

describe('prepareShareTransfer', () => {
  it.each([inbound, outbound])('keeps protocol amounts raw in either direction (%#)', async (transfer) => {
    const { clients } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...transfer, shares: '1' })
    expect(plan.amountIn).toBe('0.8')
    expect(plan.xstockShares).toMatchObject({ shares: '1', multiplier: { value: '1.25', token: binding.tokenKey, network: 'mainnet' } })
    // The plan is plain data and can be stored and handed back.
    expect(JSON.parse(JSON.stringify(plan.xstockShares))).toEqual(plan.xstockShares)
  })
  it('sizes the amount with a caller-supplied factor without reading the authority', async () => {
    const { clients, authority } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...inbound, shares: '1', multiplier: { value: '2', decimals: 8 } })
    expect(plan.amountIn).toBe('0.5')
    expect(authority.fetch).not.toHaveBeenCalled()
  })
  it('rejects a symbol alias that names a different mint', async () => {
    const { clients } = bridge()
    const aliased = { ...registry, assets: registry.assets.map((asset) => asset.id === 'solana/nvdax' ? { ...asset, locator: { kind: 'solana-mint' as const, value: 'A'.repeat(32) } } : asset) }
    await expect(prepareShareTransfer(aliased, clients, { ...inbound, shares: '1' })).rejects.toThrow(/binding/)
  })
  it('requires configured authority wiring and never assumes factor one', async () => {
    const clients = { aleo: createAleoClient({ publicClient: transportClient() as any }) }
    await expect(prepareShareTransfer(registry, clients, { ...inbound, shares: '1' })).rejects.toThrow(/xStock authority/)
  })
  it('rejects an Aleo client on a different network than the route', async () => {
    const { authority } = bridge()
    const clients = { aleo: createAleoClient({ publicClient: transportClient('testnet') as any }) }
    await expect(prepareShareTransfer(registry, clients, { ...inbound, shares: '1', xstock: authority.client.xstock })).rejects.toThrow(/network does not match/)
  })
  it('is bound on the bridge client with its configured authority', async () => {
    const { authority } = bridge()
    const client = createBridgeClient({ clients: { aleo: createAleoClient({ publicClient: transportClient() as any }) }, xstock: authority.config })
    expect((await client.prepareShareTransfer({ ...inbound, shares: '1' })).amountIn).toBe('0.8')
  })
})

describe('prepare with share data', () => {
  it('carries share data that reproduces the amount and rejects data that does not', async () => {
    const { clients } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...inbound, shares: '1' })
    expect(prepare(registry, { ...inbound, amount: plan.amountIn, xstockShares: plan.xstockShares }).xstockShares).toEqual(plan.xstockShares)
    expect(() => prepare(registry, { ...inbound, amount: '0.9', xstockShares: plan.xstockShares })).toThrow(/does not match its xStock shares/)
    expect(() => prepare(registry, { ...inbound, amount: plan.amountIn, xstockShares: { shares: '2', multiplier: plan.xstockShares!.multiplier } })).toThrow(/does not match its xStock shares/)
    expect(prepare(registry, { ...inbound, amount: '0.8' }).xstockShares).toBeUndefined()
  })
})

describe('execute with a share plan', () => {
  const run = { skipRouteStatus: true, gasPaymentMicrocredits: 1n }
  it('re-checks the multiplier before the wallet and again before broadcast', async () => {
    const { clients, checks } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...outbound, shares: '1' })
    const seen: string[] = []
    vi.mocked(aleoHyperlane.execute).mockImplementation(async (_registry, _wallet, params: any) => {
      // Stand in for the protocol executor: proving finished, the prepared event precedes any send.
      expect(checks()).toBe(2)
      await params.onProgress({ type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} })
      expect(checks()).toBe(3)
      return { transactionId: 'at1tx', receipt: { id: 'at1tx', protocol: 'hyperlane', status: 'SOURCE_SUBMITTED', protocolState: {} } } as any
    })
    await execute(registry, clients, { plan, ...run, onProgress: (event) => { seen.push(event.type) } })
    expect(seen).toEqual(['transaction-prepared'])
  })
  it('refuses before any wallet interaction when the multiplier changed after planning', async () => {
    const { clients, bump } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...outbound, shares: '1' })
    bump('1.3')
    const error = await execute(registry, clients, { plan, ...run }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(XstockMultiplierChangedError)
    expect(error).toMatchObject({ previous: '1.25', latest: { value: '1.3' } })
    expect(aleoHyperlane.execute).not.toHaveBeenCalled()
  })
  it('vetoes the proved transaction when the multiplier changes during proving', async () => {
    const { clients, bump } = bridge()
    const plan = await prepareShareTransfer(registry, clients, { ...outbound, shares: '1' })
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
    const plan = await prepareShareTransfer(registry, clients, { ...outbound, shares: '1' })
    await expect(execute(registry, clients, { plan: { ...plan, amountIn: '0.9' }, ...run })).rejects.toThrow(/does not match its xStock shares/)
    expect(aleoHyperlane.execute).not.toHaveBeenCalled()
  })
  it('does not contact the authority for a raw plan', async () => {
    const { clients, authority } = bridge()
    await execute(registry, clients, { plan: prepare(registry, { ...outbound, amount: '0.8' }), ...run })
    expect(authority.fetch).not.toHaveBeenCalled()
    expect(vi.mocked(aleoHyperlane.execute).mock.calls[0]![2].onProgress).toBeUndefined()
  })
})
