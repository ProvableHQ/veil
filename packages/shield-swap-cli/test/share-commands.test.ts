import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setup, NOW } from '../../dex-utils/test/xstock/fixtures.js'

vi.mock('../src/session.js', () => ({ loadSession: vi.fn(), formatAmount: (value: bigint) => String(value) }))
vi.mock('../src/xstocks.js', () => ({ requireXstockAuthority: vi.fn() }))
vi.mock('../src/shared.js', async (original) => ({
  ...await original<typeof import('../src/shared.js')>(),
  run: async (fn: () => Promise<void>) => fn(), step: vi.fn(), done: vi.fn(), output: vi.fn(),
}))
import { loadSession } from '../src/session.js'
import { requireXstockAuthority } from '../src/xstocks.js'
import { output } from '../src/shared.js'
import { main as shares } from '../src/commands/shares.js'
import { main as balances } from '../src/commands/balances.js'
import { main as swap } from '../src/commands/swap.js'
import { createClient } from '@provablehq/veil-core'
import { ApiClient, shieldSwapActions } from '@provablehq/shield-swap-sdk'

const nvdax = { address: '1field', symbol: 'NVDAx', decimals: 8, underlying_program: 'shield_arc22_nvdax.aleo', amm_token_program: 'wrapper.aleo' }
const usdcx = { address: '2field', symbol: 'USDCx', decimals: 6, underlying_program: 'usdcx.aleo', amm_token_program: 'usdcx.aleo' }

/** Builds the session a share command sees: a real SDK client over a mocked DEX API and authority. */
function session(authority = setup(), tokens: unknown[] = [nvdax, usdcx]) {
  const api = new ApiClient({ baseUrl: 'https://dex.invalid' })
  vi.spyOn(api, 'getTokens').mockResolvedValue({ data: tokens } as any)
  const route = vi.spyOn(api, 'getRoute').mockResolvedValue({ data: {
    token_in: '1field', token_out: '2field', estimated_amount_out: '1.5', protocol_revision: 1,
    hops: [{ pool_key: '3field', token_in: '1field', token_out: '2field' }],
  } } as any)
  const request = vi.fn()
  const client = createClient({ transport: { config: { type: 'test', key: 'test', name: 'test', network: 'mainnet', request }, request } })
    .extend(shieldSwapActions({ api, xstock: authority.config }))
  vi.spyOn(client, 'getBalances').mockResolvedValue({ '1field': { symbol: 'NVDAx', decimals: 8, private: 100000000n, public: 0n, total: 100000000n } })
  vi.spyOn(client, 'resolveDexImports').mockResolvedValue({ 'wrapper.aleo': 'program wrapper.aleo;' })
  const submit = vi.spyOn(client, 'swap')
  vi.mocked(loadSession).mockResolvedValue({ client, network: 'mainnet', account: { address: 'aleo1account' } } as any)
  return { client, route, submit, authority }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
})
afterEach(() => vi.restoreAllMocks())

describe('CLI share conversion and balances', () => {
  it('shows multiplied shares while preserving every atomic balance in JSON', async () => {
    session()
    await balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ multiplier: { value: '1.25' }, tokens: [{
      private: 100000000n, public: 0n, total: 100000000n,
      shares: { private: '1.25', public: '0', total: '1.25' },
    }] })
  })
  it('converts entered shares to raw token units and atomic units once', async () => {
    session()
    await shares(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1', requestedShares: '1', atomic: 80000000n, rawTokenUnits: '0.8', multiplier: { value: '1.25' } })
  })
  it('keeps explicit raw spends fixed while deriving their displayed shares', async () => {
    session()
    await shares(['--token', 'NVDAx', '--raw', '100000000', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1.25', atomic: 100000000n, rawTokenUnits: '1' })
  })
  it('rejects a share debit above the private balance', async () => {
    session()
    await expect(shares(['--token', 'NVDAx', '--shares', '2', '--network', 'mainnet', '--json'])).rejects.toThrow(/Insufficient spendable/)
    expect(output).not.toHaveBeenCalled()
  })
  it('does not display unavailable factors as raw shares', async () => {
    const authority = setup()
    authority.outcome.status = 'blocked'
    session(authority)
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/activation-pending/)
    expect(output).not.toHaveBeenCalled()
  })
  it('stops every share command before the session when no authority is configured', async () => {
    session()
    vi.mocked(requireXstockAuthority).mockImplementation(() => { throw new Error('Share support requires SHIELD_SWAP_XSTOCK_API_URL') })
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/SHIELD_SWAP_XSTOCK_API_URL/)
    await expect(shares(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])).rejects.toThrow(/SHIELD_SWAP_XSTOCK_API_URL/)
    expect(loadSession).not.toHaveBeenCalled()
    vi.mocked(requireXstockAuthority).mockReset()
  })
  it('runs the real SDK share quote path once for a CLI dry run', async () => {
    const { route, submit } = session()
    await swap(['--from', 'NVDAx', '--to', 'USDCx', '--amount-shares', '1', '--network', 'mainnet', '--json'])
    expect(route).toHaveBeenCalledExactlyOnceWith({ token_in: '1field', token_out: '2field', amount_in: '0.8' })
    expect(submit).not.toHaveBeenCalled()
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ submitted: false,
      quote: { amountIn: 80000000n, expectedOut: 1500000n, minOut: 1492500n }, shareIntent: { shares: '1', multiplier: { value: '1.25' } },
    })
  })

  it('rejects conflicting DEX decimals through the shared display helper', async () => {
    session(setup(), [{ ...nvdax, decimals: 6 }, usdcx])
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/decimals conflict/)
    expect(output).not.toHaveBeenCalled()
  })

})
