import { describe, expect, it, vi } from 'vitest'
import type { Client } from '@provablehq/veil-core'
import { prepare } from '../../src/actions/prepare.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import {
  buildAleoHyperlanePrivateTransferCall,
  calculateHyperlanePrivateTransferAmount,
  readHyperlanePrivateTransferFeeBps,
  planHyperlanePrivateTransferFees,
  quoteAleoHyperlanePrivateTransfer,
  hyperlane,
} from '../../src/index.js'
import { assertPrivateTransferQuote } from '../../src/protocols/hyperlane/privateTransferCall.js'

const ROUTE = 'hyperlane:aleo/eth->ethereum/eth'
const FEE_MAPPING = 'private_transfer_fee_bps__'
const DEFAULT_HOOK = DEFAULT_BRIDGE_REGISTRY.routes.find(route => route.id === ROUTE)!.metadata!.aleoMailboxDefaultHook as string
const REQUIRED_HOOK = DEFAULT_BRIDGE_REGISTRY.routes.find(route => route.id === ROUTE)!.metadata!.aleoMailboxRequiredHook as string
const GAS = '{ gas_overhead: 159337u128, exchange_rate: 402u128, gas_price: 1000000000u128 }'
const MAX_U128 = (1n << 128n) - 1n

// Synthetic private-ABI activation for deterministic read-only tests only.
function fixture(options: { rate?: unknown; metadata?: Record<string, string | number | boolean>; gas?: string; hookType?: string } = {}) {
  const registry = { ...DEFAULT_BRIDGE_REGISTRY, routes: DEFAULT_BRIDGE_REGISTRY.routes.map(route => route.id === ROUTE
    ? { ...route, metadata: { ...route.metadata,
        aleoPrivateTransferAbi: 'transfer_remote_private_v1',
        aleoPrivateTransferCommit: 'c8b413bef975e736d9c9f52d4f4ce6113f8846ae',
        aleoPrivateTransferFeeMapping: FEE_MAPPING, aleoPrivateTransferFeeKey: 'false', ...options.metadata,
      } } : route) }
  const plan = prepare(registry, {
    source: { chain: 'aleo', asset: 'eth' }, destination: { chain: 'ethereum', asset: 'eth' },
    amount: '1', recipient: '0x0000000000000000000000000000000000000001',
  })
  const request = vi.fn(async ({ params }: { params: { mapping: string; key: string } }): Promise<unknown> => {
    if (params.mapping === FEE_MAPPING || params.mapping === 'private_transfer_fee_bps') return options.rate === undefined ? '25u16' : options.rate
    if (params.mapping === 'hooks') return options.hookType ?? (params.key === REQUIRED_HOOK ? '3u8' : '4u8')
    if (params.mapping === 'destination_gas_configs') return options.gas ?? GAS
    throw new Error(`Unexpected mapping ${params.mapping}`)
  })
  return { registry, plan, request, client: { request } as unknown as Client }
}

describe('private transfer token accounting', () => {
  it.each([0, 1, 25, 9999])('matches contract fee rounding at %i bps through u128::MAX', feeBps => {
    for (const amountAtomic of [1n, 399n, 400n, 10_001n, MAX_U128]) {
      const quote = calculateHyperlanePrivateTransferAmount({ amountAtomic, feeBps })
      expect(quote.protocolFeeAtomic).toBe(amountAtomic * BigInt(feeBps) / 10_000n)
      expect(quote.netAmountAtomic + quote.protocolFeeAtomic).toBe(amountAtomic)
    }
  })

  it.each([-1, 10000, 0.5, NaN])('rejects invalid fee bps %s', feeBps => {
    expect(() => calculateHyperlanePrivateTransferAmount({ amountAtomic: 100n, feeBps })).toThrow(/fee rate/)
  })

  it.each([0n, -1n, MAX_U128 + 1n])('rejects invalid gross token amounts %s', amountAtomic => {
    expect(() => calculateHyperlanePrivateTransferAmount({ amountAtomic, feeBps: 25 })).toThrow(/positive u128/)
  })

  it('includes the token fee in gross funding and separates both credits sources', () => {
    const fees = planHyperlanePrivateTransferFees({ amountAtomic: 10_000n, feeBps: 25, dispatchCreditsMicrocredits: 100n })
    expect(fees).toEqual({ grossAmountAtomic: 10_000n, protocolFeeAtomic: 25n, netAmountAtomic: 9975n,
      feeBps: 25, tokenRecordAmountAtomic: 10_000n, dispatchCreditsRecordMicrocredits: 100n,
      executionFeeMicrocredits: null, totalMicrocredits: null,
    })
    expect(planHyperlanePrivateTransferFees({ amountAtomic: 10_000n, feeBps: 25, dispatchCreditsMicrocredits: 100n, executionFeeMicrocredits: 500n }).totalMicrocredits).toBe(600n)
  })

  it.each([-1n, 1n << 64n])('rejects invalid credits amounts %s', amount => {
    expect(() => planHyperlanePrivateTransferFees({ amountAtomic: 100n, feeBps: 25, dispatchCreditsMicrocredits: amount })).toThrow(/u64/)
    expect(() => planHyperlanePrivateTransferFees({ amountAtomic: 100n, feeBps: 25, dispatchCreditsMicrocredits: 0n, executionFeeMicrocredits: amount })).toThrow(/u64/)
  })
})

describe('private transfer on-chain fee quote', () => {
  it('reads the reviewed deployed fee slot and deducts the fee from expected destination tokens', async () => {
    const { registry, plan, client, request } = fixture()
    const quote = await hyperlane.aleo.quotePrivateTransfer(client, { registry, plan })
    expect(request).toHaveBeenCalledWith({ method: 'getMappingValue', params: {
      programId: 'hyp_warp_token_eth_v2.aleo', mapping: 'private_transfer_fee_bps__', key: 'false',
    } })
    expect(quote).toMatchObject({ grossAmountAtomic: 10n ** 18n, protocolFeeAtomic: 2_500_000_000_000_000n,
      netAmountAtomic: 997_500_000_000_000_000n, destinationAmountAtomic: 997_500_000_000_000_000n,
      amountIn: '1', amountOut: '0.9975', tokenRecordAmountAtomic: 10n ** 18n,
      dispatchCreditsRecordMicrocredits: 8_174_147n, executionFeeMicrocredits: null, totalMicrocredits: null,
    })
    expect(quote.hookPayments).toEqual([
      { hook: DEFAULT_HOOK, paymentMicrocredits: 8_174_147n }, { hook: REQUIRED_HOOK, paymentMicrocredits: 0n },
    ])
  })

  it('supports an explicitly reviewed older mapping slot without guessing a fallback', async () => {
    const { registry, plan, client, request } = fixture({ metadata: { aleoPrivateTransferFeeMapping: 'private_transfer_fee_bps', aleoPrivateTransferFeeKey: 'true' } })
    await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })
    expect(request.mock.calls[0]![0].params).toMatchObject({ mapping: 'private_transfer_fee_bps', key: 'true' })
  })

  it.each([null, 'null'])('defaults only an absent fee entry to zero (%s)', async rate => {
    const { registry, plan, client } = fixture({ rate })
    expect((await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).protocolFeeAtomic).toBe(0n)
  })

  it.each(['10000u16', '65535u16', '25u64', '-1u16', {}, 'bad'])('rejects invalid fee response %s', async rate => {
    const { registry, plan, client } = fixture({ rate })
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow(/Invalid Hyperlane private transfer fee/)
  })

  it('propagates fee lookup failures rather than treating them as zero', async () => {
    const { registry, plan, client, request } = fixture()
    request.mockRejectedValueOnce(new Error('Aleo unavailable'))
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow(/Aleo unavailable/)
  })

  it('reads a fresh fee every time instead of caching a stale quote', async () => {
    const { registry, plan, client, request } = fixture()
    expect((await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).feeBps).toBe(25)
    request.mockImplementationOnce(async () => '50u16')
    const fresh = await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })
    expect(fresh.feeBps).toBe(50)
    expect(fresh.amountOut).toBe('0.995')
  })

  it('charges both hook invocations even when they refer to the same IGP', async () => {
    const { registry, plan, client } = fixture({ metadata: { aleoMailboxRequiredHook: DEFAULT_HOOK } })
    const quote = await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })
    expect(quote.dispatchCreditsRecordMicrocredits).toBe(16_348_294n)
    expect(quote.hookPayments).toHaveLength(2)
  })

  it('honors a custom effective hook and permits reviewed no-op dispatch payments', async () => {
    const { registry, plan, client, request } = fixture({ metadata: { aleoHook: REQUIRED_HOOK }, hookType: '0u8' })
    const quote = await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })
    expect(quote.dispatchCreditsRecordMicrocredits).toBe(0n)
    expect(quote.hookPayments.every(payment => payment.hook === REQUIRED_HOOK)).toBe(true)
    expect(request.mock.calls.some(args => args[0].params.mapping === 'destination_gas_configs')).toBe(false)
  })

  it('uses the 50000 gas-limit fallback for a reviewed zero limit', async () => {
    const { registry, plan, client } = fixture({ metadata: { aleoRemoteRouterGas: '0' } })
    expect((await quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).dispatchCreditsRecordMicrocredits).toBe(8_415_347n)
  })

  it.each(['1u8', '4u16'])('rejects unknown or malformed hook types %s', async hookType => {
    const { registry, plan, client } = fixture({ hookType })
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow(/hook type/)
  })

  it.each([
    '{ gas_overhead: 0u128, gas_price: 1u64, exchange_rate: 1u128 }',
    '{ gas_overhead: 0u128, gas_price: 1u128, gas_price: 2u128, exchange_rate: 1u128 }',
    `{ gas_overhead: ${MAX_U128}u128, gas_price: 1u128, exchange_rate: 1u128 }`,
    `{ gas_overhead: 0u128, gas_price: ${MAX_U128}u128, exchange_rate: 1u128 }`,
  ])('rejects malformed or overflowing hook gas configuration', async gas => {
    const { registry, plan, client } = fixture({ gas })
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow()
  })

  it('rejects a combined dispatch record requirement that exceeds u64', async () => {
    const { registry, plan, client } = fixture({
      metadata: { aleoMailboxRequiredHook: DEFAULT_HOOK, aleoRemoteRouterGas: '1' },
      gas: `{ gas_overhead: 0u128, gas_price: ${(1n << 63n) * 10_000_000_000n}u128, exchange_rate: 1u128 }`,
    })
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow(/u64/)
  })

  it('requires explicit reviewed private ABI and fee metadata before any reads', async () => {
    const { plan, client, request } = fixture()
    const unreviewed = { ...DEFAULT_BRIDGE_REGISTRY, routes: DEFAULT_BRIDGE_REGISTRY.routes.map(route => route.id === ROUTE
      ? { ...route, metadata: Object.fromEntries(Object.entries(route.metadata ?? {}).filter(([key]) => !key.startsWith('aleoPrivateTransfer'))) } : route) }
    await expect(quoteAleoHyperlanePrivateTransfer(unreviewed, client, { plan })).rejects.toThrow(/reviewed ABI/)
    expect(request).not.toHaveBeenCalled()
  })

  it('rejects invalid recipients before any fee reads', async () => {
    const { registry, plan, client, request } = fixture()
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan: { ...plan, recipient: 'bad' } })).rejects.toThrow(/recipient/)
    expect(request).not.toHaveBeenCalled()
  })

  it('converts net local tokens to destination units, rounding down only at conversion', async () => {
    const { registry, plan, client } = fixture()
    const differentDecimals = { ...registry, assets: registry.assets.map(asset => asset.id === plan.destinationAsset.id ? { ...asset, decimals: 6 } : asset),
      routes: registry.routes.map(route => route.id === ROUTE ? { ...route, metadata: { ...route.metadata, aleoRemoteDecimals: 6 } } : route),
    }
    const quote = await quoteAleoHyperlanePrivateTransfer(differentDecimals, client, { plan })
    expect(quote.destinationAmountAtomic).toBe(997_500n)
    expect(quote.amountOut).toBe('0.9975')
  })

  it('validates a standalone fee slot before querying a client', async () => {
    const { client, request } = fixture()
    await expect(readHyperlanePrivateTransferFeeBps(client, { program: 'bad', mapping: FEE_MAPPING, key: 'false' })).rejects.toThrow(/mapping/)
    expect(request).not.toHaveBeenCalled()
  })

  it('quotes and builds calls for all 17 active mainnet private outbound routes including scaled routes', async () => {
    const outboundRoutes = DEFAULT_BRIDGE_REGISTRY.routes.filter(route =>
      route.protocol === 'hyperlane' && route.environment === 'mainnet' && route.availability === 'active'
      && route.sourceAssetId.startsWith('aleo/'))
    expect(outboundRoutes).toHaveLength(17)

    const quotesByRoute = new Map<string, Awaited<ReturnType<typeof quoteAleoHyperlanePrivateTransfer>>>()
    for (const route of outboundRoutes) {
      const source = DEFAULT_BRIDGE_REGISTRY.assets.find(asset => asset.id === route.sourceAssetId)!
      const destination = DEFAULT_BRIDGE_REGISTRY.assets.find(asset => asset.id === route.destinationAssetId)!
      const plan = prepare(DEFAULT_BRIDGE_REGISTRY, {
        source: { chain: source.chainId, asset: source.key },
        destination: { chain: destination.chainId, asset: destination.key },
        amount: '1',
        recipient: destination.chainId === 'solana'
          ? '11111111111111111111111111111111'
          : '0x0000000000000000000000000000000000000001',
        bridgeProtocol: 'hyperlane',
      })
      const requiredHook = route.metadata!.aleoMailboxRequiredHook as string
      const request = vi.fn(async ({ params }: { params: { mapping: string; key: string } }): Promise<unknown> => {
        if (params.mapping === FEE_MAPPING) return '25u16'
        if (params.mapping === 'hooks') return params.key === requiredHook ? '3u8' : '4u8'
        if (params.mapping === 'destination_gas_configs') return GAS
        throw new Error(`Unexpected mapping ${params.mapping}`)
      })
      const quote = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, { request } as unknown as Client, { plan })
      const call = buildAleoHyperlanePrivateTransferCall(DEFAULT_BRIDGE_REGISTRY, { plan, quote })
      expect(call.function, route.id).toBe('transfer_remote_private')
      expect(call.inputs, route.id).toHaveLength(11)
      expect(quote.amountOut, route.id).toBe('0.9975')
      quotesByRoute.set(route.id, quote)
    }

    // Explicitly verify all three scaled routes keep wire precision separate from destination token units.
    expect(quotesByRoute.get('hyperlane:aleo/usdt->ethereum/usdt')).toMatchObject({
      grossAmountAtomic: 1_000_000n,
      protocolFeeAtomic: 2_500n,
      netAmountAtomic: 997_500n,
      destinationAmountAtomic: 997_500n,
      amountOut: '0.9975',
    })
    expect(quotesByRoute.get('hyperlane:aleo/bat->solana/bat')).toMatchObject({
      grossAmountAtomic: 10n ** 18n,
      protocolFeeAtomic: 2_500_000_000_000_000n,
      netAmountAtomic: 997_500_000_000_000_000n,
      destinationAmountAtomic: 99_750_000n,
      amountOut: '0.9975',
    })
    expect(quotesByRoute.get('hyperlane:aleo/paxg->solana/paxg')).toMatchObject({
      grossAmountAtomic: 10n ** 18n,
      protocolFeeAtomic: 2_500_000_000_000_000n,
      netAmountAtomic: 997_500_000_000_000_000n,
      destinationAmountAtomic: 997_500n,
      amountOut: '0.9975',
    })
  })

  it('handles fee rounding, downward truncation, and sub-unit rejection across scaled routes', async () => {
    const mockClient = (rate: string) => ({
      request: vi.fn(async ({ params }: { params: { mapping: string; key: string } }): Promise<unknown> => {
        if (params.mapping === FEE_MAPPING) return rate
        if (params.mapping === 'hooks') return params.key === REQUIRED_HOOK ? '3u8' : '4u8'
        if (params.mapping === 'destination_gas_configs') return GAS
        throw new Error(`Unexpected mapping ${params.mapping}`)
      }),
    }) as unknown as Client

    const makePlan = (asset: 'usdt' | 'bat' | 'paxg', chain: 'ethereum' | 'solana', amount: string) => prepare(DEFAULT_BRIDGE_REGISTRY, {
      source: { chain: 'aleo', asset },
      destination: { chain, asset },
      amount,
      recipient: chain === 'solana' ? '11111111111111111111111111111111' : '0x0000000000000000000000000000000000000001',
      bridgeProtocol: 'hyperlane',
    })

    // USDT -> Ethereum (6 local -> 18 wire -> 6 dest): 1 atomic unit at 25 bps rounds fee down to 0, net 1 destination unit.
    const tinyUsdt = makePlan('usdt', 'ethereum', '0.000001')
    const usdtQuote = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('25u16'), { plan: tinyUsdt })
    expect(usdtQuote).toMatchObject({ grossAmountAtomic: 1n, protocolFeeAtomic: 0n, netAmountAtomic: 1n, destinationAmountAtomic: 1n, amountOut: '0.000001' })
    expect(() => assertPrivateTransferQuote(DEFAULT_BRIDGE_REGISTRY, tinyUsdt, usdtQuote)).not.toThrow()

    // BAT -> Solana (18 local -> 18 wire -> 8 dest): 1 destination unit passes at 0 bps, fails below 1 destination unit at 25 bps,
    // and 2 destination units at 25 bps truncates down to 1 destination unit.
    const oneBatUnit = makePlan('bat', 'solana', '0.00000001')
    const batZeroFee = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('0u16'), { plan: oneBatUnit })
    expect(batZeroFee).toMatchObject({ grossAmountAtomic: 10n ** 10n, protocolFeeAtomic: 0n, netAmountAtomic: 10n ** 10n, destinationAmountAtomic: 1n, amountOut: '0.00000001' })
    await expect(quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('25u16'), { plan: oneBatUnit })).rejects.toThrow(/positive destination units/)

    const twoBatUnits = makePlan('bat', 'solana', '0.00000002')
    const batTruncated = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('25u16'), { plan: twoBatUnits })
    expect(batTruncated).toMatchObject({
      grossAmountAtomic: 20_000_000_000n,
      protocolFeeAtomic: 50_000_000n,
      netAmountAtomic: 19_950_000_000n,
      destinationAmountAtomic: 1n,
      amountOut: '0.00000001',
    })
    expect(() => assertPrivateTransferQuote(DEFAULT_BRIDGE_REGISTRY, twoBatUnits, batTruncated)).not.toThrow()
    expect(() => assertPrivateTransferQuote(DEFAULT_BRIDGE_REGISTRY, twoBatUnits, { ...batTruncated, amountOut: '0.00000002' })).toThrow(/quote/)

    // PAXG -> Solana (18 local -> 18 wire -> 6 dest): same boundary checks at 10^12 scaling.
    const onePaxgUnit = makePlan('paxg', 'solana', '0.000001')
    const paxgZeroFee = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('0u16'), { plan: onePaxgUnit })
    expect(paxgZeroFee).toMatchObject({ grossAmountAtomic: 10n ** 12n, destinationAmountAtomic: 1n, amountOut: '0.000001' })
    await expect(quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('25u16'), { plan: onePaxgUnit })).rejects.toThrow(/positive destination units/)

    const twoPaxgUnits = makePlan('paxg', 'solana', '0.000002')
    const paxgTruncated = await quoteAleoHyperlanePrivateTransfer(DEFAULT_BRIDGE_REGISTRY, mockClient('25u16'), { plan: twoPaxgUnits })
    expect(paxgTruncated).toMatchObject({
      grossAmountAtomic: 2_000_000_000_000n,
      protocolFeeAtomic: 5_000_000_000n,
      netAmountAtomic: 1_995_000_000_000n,
      destinationAmountAtomic: 1n,
      amountOut: '0.000001',
    })
    expect(() => assertPrivateTransferQuote(DEFAULT_BRIDGE_REGISTRY, twoPaxgUnits, paxgTruncated)).not.toThrow()
  })

  it('applies identical two-step local -> wire -> destination conversion in quoting and call validation', async () => {
    const { registry, plan, client } = fixture()
    // Simulate a lower wire precision (18 local -> 6 wire -> 18 destination) so wire truncation is observable.
    const lowWireRegistry = {
      ...registry,
      routes: registry.routes.map(route => route.id === ROUTE
        ? { ...route, metadata: { ...route.metadata, aleoRemoteDecimals: 6 } }
        : route),
    }
    const lowWirePlan = prepare(lowWireRegistry, {
      source: { chain: 'aleo', asset: 'eth' },
      destination: { chain: 'ethereum', asset: 'eth' },
      amount: '0.000002',
      recipient: '0x0000000000000000000000000000000000000001',
    })
    const quote = await quoteAleoHyperlanePrivateTransfer(lowWireRegistry, client, { plan: lowWirePlan })
    // 2e12 gross - 5e9 fee = 1.995e12 net -> wire (6 dec) truncates to 1 -> dest (18 dec) = 1e12.
    expect(quote).toMatchObject({
      netAmountAtomic: 1_995_000_000_000n,
      destinationAmountAtomic: 1_000_000_000_000n,
      amountOut: '0.000001',
    })
    expect(() => assertPrivateTransferQuote(lowWireRegistry, lowWirePlan, quote)).not.toThrow()
    expect(() => assertPrivateTransferQuote(lowWireRegistry, lowWirePlan, {
      ...quote,
      destinationAmountAtomic: 1_995_000_000_000n,
      amountOut: '0.000001995',
    })).toThrow(/quote/)
  })

  it('scales up when destination token has more decimals than Aleo local token (e.g. 6 -> 18 -> 18)', async () => {
    const usdtRoute = 'hyperlane:aleo/usdt->ethereum/usdt'
    const upscaledRegistry = {
      ...DEFAULT_BRIDGE_REGISTRY,
      assets: DEFAULT_BRIDGE_REGISTRY.assets.map(asset => asset.id === 'ethereum/usdt' ? { ...asset, decimals: 18 } : asset),
    }
    const plan = prepare(upscaledRegistry, {
      source: { chain: 'aleo', asset: 'usdt' },
      destination: { chain: 'ethereum', asset: 'usdt' },
      amount: '1',
      recipient: '0x0000000000000000000000000000000000000001',
    })
    const requiredHook = upscaledRegistry.routes.find(r => r.id === usdtRoute)!.metadata!.aleoMailboxRequiredHook as string
    const client = {
      request: vi.fn(async ({ params }: { params: { mapping: string; key: string } }): Promise<unknown> => {
        if (params.mapping === FEE_MAPPING) return '25u16'
        if (params.mapping === 'hooks') return params.key === requiredHook ? '3u8' : '4u8'
        if (params.mapping === 'destination_gas_configs') return GAS
        throw new Error(`Unexpected mapping ${params.mapping}`)
      }),
    } as unknown as Client
    const quote = await quoteAleoHyperlanePrivateTransfer(upscaledRegistry, client, { plan })
    expect(quote).toMatchObject({
      grossAmountAtomic: 1_000_000n,
      protocolFeeAtomic: 2_500n,
      netAmountAtomic: 997_500n,
      destinationAmountAtomic: 997_500_000_000_000_000n,
      amountOut: '0.9975',
    })
    expect(() => assertPrivateTransferQuote(upscaledRegistry, plan, quote)).not.toThrow()
  })

  it.each([
    ['mismatched local decimals', { aleoLocalDecimals: 6 }],
    ['wire-local diff > 18', { aleoRemoteDecimals: 37 }],
    ['destination-wire diff > 18', { aleoRemoteDecimals: 37, aleoLocalDecimals: 18 }],
  ])('rejects invalid decimal configuration (%s) before any network read', async (_label, metadata) => {
    const { registry, plan, client, request } = fixture({ metadata })
    await expect(quoteAleoHyperlanePrivateTransfer(registry, client, { plan })).rejects.toThrow(/decimals/)
    expect(request).not.toHaveBeenCalled()
  })
})
