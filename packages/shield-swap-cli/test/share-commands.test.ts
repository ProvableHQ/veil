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

describe('CLI share conversion and balances', () => {
  it('shows multiplied shares while preserving every atomic balance in JSON', async () => {
    vi.mocked(loadXstocks).mockReturnValue(setup().client)
    await balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ tokens: [{
      private: 100000000n, public: 0n, total: 100000000n,
      shares: { private: '1.25', public: '0', total: '1.25' },
    }] })
  })
  it('converts entered shares to raw token units and atomic units once', async () => {
    vi.mocked(loadXstocks).mockReturnValue(setup().client)
    await shares(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1', atomic: 80000000n, rawTokenUnits: '0.8' })
  })
  it('keeps explicit raw spends fixed while deriving their displayed shares', async () => {
    vi.mocked(loadXstocks).mockReturnValue(setup().client)
    await shares(['--token', 'NVDAx', '--raw', '100000000', '--network', 'mainnet', '--json'])
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ shares: '1.25', atomic: 100000000n, rawTokenUnits: '1' })
  })
  it('does not display unavailable factors as raw shares', async () => {
    const { client, outcome } = setup()
    outcome.status = 'blocked'
    vi.mocked(loadXstocks).mockReturnValue(client)
    await expect(balances(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])).rejects.toThrow(/activation-pending/)
    expect(output).not.toHaveBeenCalled()
  })
})
