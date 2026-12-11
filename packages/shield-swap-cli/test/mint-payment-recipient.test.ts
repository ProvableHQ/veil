import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSession } from '../src/session.js'
import { main } from '../src/commands/mint.js'
vi.mock('../src/session.js', async original => ({ ...await original<object>(), loadSession: vi.fn() }))
let exitCode: typeof process.exitCode
beforeEach(() => {
  exitCode = process.exitCode
  process.exitCode = undefined
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { process.exitCode = exitCode; vi.restoreAllMocks() })

describe('mint recipient dry run', () => {
  it('prints a plan for the canonical private account without submitting', async () => {
    const mint = vi.fn()
    vi.mocked(loadSession).mockResolvedValue({
      network: 'testnet', account: { address: 'aleo1canonical' }, client: {
        getPool: async () => ({ token0: '1field', token1: '2field' }),
        getTradeControls: async () => ({ tradeable: true }),
        listTokens: async () => [{ id: '1field', symbol: 'A', decimals: 0 }, { id: '2field', symbol: 'B', decimals: 0 }],
        getBalances: async () => ({ '1field': { private: 100n }, '2field': { private: 100n } }),
        previewMint: async () => ({ liquidity: 1n, amount0: 1n, amount1: 1n, inRange: true, tickLower: -200, tickUpper: 200, tickCurrent: 0, fee: 100, tickSpacing: 200, feeTierSpacing: 200 }),
        mint,
      },
    } as any)
    await main(['--pool', '1field', '--percent', '1'])
    expect(process.exitCode).toBeUndefined()
    expect(mint).not.toHaveBeenCalled()
  })
  it('refuses a marked account before reading pools or planning', async () => {
    const getPool = vi.fn()
    vi.mocked(loadSession).mockResolvedValue({ network: 'testnet', account: { address: 'aleox1exchange' }, client: { getPool } } as any)
    await main(['--pool', '1field', '--percent', '1'])
    expect(process.exitCode).toBe(1)
    expect(getPool).not.toHaveBeenCalled()
  })
})
