import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setup, NOW } from '../../xstock/test/fixtures.js'

vi.mock('../src/session.js', () => ({ loadSession: vi.fn(), formatAmount: (value: bigint) => String(value) }))
vi.mock('../src/xstocks.js', () => ({ loadXstocks: vi.fn() }))
vi.mock('../src/shared.js', async (original) => ({
  ...await original<typeof import('../src/shared.js')>(),
  run: async (fn: () => Promise<void>) => fn(), step: vi.fn(), done: vi.fn(), output: vi.fn(),
}))
import { loadSession } from '../src/session.js'
import { loadXstocks } from '../src/xstocks.js'
import { output } from '../src/shared.js'
import { main as shares } from '../src/commands/shares.js'
import { main as balances } from '../src/commands/balances.js'
import { main as swap } from '../src/commands/swap.js'
import { createClient } from '@provablehq/veil-core'
import { ApiClient, shieldSwapActions } from '@provablehq/shield-swap-sdk'

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
  const token = { id: '1field', symbol: 'NVDAx', decimals: 8, underlyingProgram: 'shield_arc22_nvdax.aleo' }
  vi.mocked(loadSession).mockResolvedValue({ network: 'mainnet', account: { address: 'aleo1account' }, client: {
    tokenData: async () => token,
    getBalances: async () => ({ '1field': { symbol: token.symbol, decimals: token.decimals, private: 100000000n, public: 0n, total: 100000000n } }),
  } } as any)
})
afterEach(() => vi.restoreAllMocks())

// loadXstocks returns a reader that also releases its evidence database.
const closable = <T extends object>(client: T) => Object.assign(client, { close: vi.fn(async () => {}) })

describe('CLI share conversion and balances', () => {
  it('shows multiplied shares while preserving every atomic balance in JSON', async () => {
    vi.mocked(loadXstocks).mockReturnValue(closable(setup().client))
    await balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ tokens: [{
      private: 100000000n, public: 0n, total: 100000000n,
      shares: { private: '1.25', public: '0', total: '1.25' },
    }] })
  })
  it('converts entered shares to raw token units and atomic units once', async () => {
    const xstocks = closable(setup().client)
    vi.mocked(loadXstocks).mockReturnValue(xstocks)
    await shares(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1', atomic: 80000000n, rawTokenUnits: '0.8' })
    expect(xstocks.close).toHaveBeenCalledOnce()
  })
  it('converts shares without requiring a covering private balance', async () => {
    const session = await loadSession()
    vi.spyOn(session.client, 'getBalances').mockResolvedValue({})
    vi.mocked(loadXstocks).mockReturnValue(closable(setup().client))
    await shares(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ atomic: 80000000n })
  })
  it('rejects a malformed --raw amount before loading the session', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => { throw new Error(`exit ${code}`) }) as any)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(shares(['--token', 'NVDAx', '--raw', 'abc'])).rejects.toThrow('exit')
    expect(exit).toHaveBeenCalled()
    expect(loadSession).not.toHaveBeenCalled()
  })
  it('keeps explicit raw spends fixed while deriving their displayed shares', async () => {
    vi.mocked(loadXstocks).mockReturnValue(closable(setup().client))
    await shares(['--token', 'NVDAx', '--raw', '100000000', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1.25', atomic: 100000000n, rawTokenUnits: '1' })
  })
  it('does not display unavailable factors as raw shares', async () => {
    const { client, outcome } = setup()
    outcome.status = 'blocked'
    vi.mocked(loadXstocks).mockReturnValue(closable(client))
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/activation-pending/)
    expect(output).not.toHaveBeenCalled()
  })
  it('runs the real SDK share quote path once for a CLI dry run', async () => {
    const api = new ApiClient({ baseUrl: 'https://dex.invalid' })
    vi.spyOn(api, 'getTokens').mockResolvedValue({ data: [
      { address: '1field', symbol: 'NVDAx', decimals: 8, underlying_program: 'shield_arc22_nvdax.aleo', amm_token_program: 'wrapper.aleo' },
      { address: '2field', symbol: 'USDCx', decimals: 6, underlying_program: 'usdcx.aleo', amm_token_program: 'usdcx.aleo' },
    ] } as any)
    const route = vi.spyOn(api, 'getRoute').mockResolvedValue({ data: {
      token_in: '1field', token_out: '2field', estimated_amount_out: '1.5', protocol_revision: 1,
      hops: [{ pool_key: '3field', token_in: '1field', token_out: '2field' }],
    } } as any)
    const request = vi.fn()
    const client = createClient({ transport: { config: { type: 'test', key: 'test', name: 'test', network: 'mainnet', request }, request } }).extend(shieldSwapActions({ api }))
    vi.spyOn(client, 'getBalances').mockResolvedValue({ '1field': { symbol: 'NVDAx', decimals: 8, private: 100000000n, public: 0n, total: 100000000n } })
    vi.spyOn(client, 'resolveDexImports').mockResolvedValue({ 'wrapper.aleo': 'program wrapper.aleo;' })
    const submit = vi.spyOn(client, 'swap')
    vi.mocked(loadSession).mockResolvedValue({ client, network: 'mainnet' } as any)
    vi.mocked(loadXstocks).mockReturnValue(closable(setup().client))
    await swap(['--from', 'NVDAx', '--to', 'USDCx', '--amount-shares', '1', '--network', 'mainnet', '--json'])
    expect(route).toHaveBeenCalledExactlyOnceWith({ token_in: '1field', token_out: '2field', amount_in: '0.8' })
    expect(submit).not.toHaveBeenCalled()
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ submitted: false,
      quote: { amountIn: 80000000n, expectedOut: 1500000n, minOut: 1492500n }, shareIntent: { shares: '1' },
    })
  })

  it('rejects conflicting DEX decimals through the shared display helper', async () => {
    const session = await loadSession()
    vi.spyOn(session.client, 'tokenData').mockResolvedValue({ id: '1field', symbol: 'NVDAx', decimals: 6, underlyingProgram: 'shield_arc22_nvdax.aleo' })
    vi.mocked(loadXstocks).mockReturnValue(closable(setup().client))
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/decimals conflict/)
    expect(output).not.toHaveBeenCalled()
  })

})
