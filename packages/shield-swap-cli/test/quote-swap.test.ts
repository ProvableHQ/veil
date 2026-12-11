import { beforeEach, describe, expect, it, vi } from 'vitest'

import { XstockMultiplierChangedError } from '@provablehq/shield-swap-sdk'

vi.mock('../src/session.js', () => ({ loadSession: vi.fn(), formatAmount: (n: bigint) => String(n) }))
vi.mock('../src/shared.js', async (original) => ({
  ...await original<typeof import('../src/shared.js')>(),
  run: async (fn: () => Promise<void>) => fn(),
  step: vi.fn(), done: vi.fn(), output: vi.fn(),
}))
vi.mock('../src/xstocks.js', () => ({ requireXstockAuthority: vi.fn() }))
import { requireXstockAuthority } from '../src/xstocks.js'
import { loadSession } from '../src/session.js'
import { output } from '../src/shared.js'
import { main as swapMain } from '../src/commands/swap.js'
import { main as concurrentMain } from '../src/commands/swap-concurrent.js'

const token = { id: '1field', symbol: 'A', decimals: 6, ammTokenProgram: 'a.aleo' }
const offer = { version: 1, network: 'testnet', program: 'shield_swap.aleo', from: token, to: { ...token, id: '2field', symbol: 'B' }, amountIn: 1000000n, expectedOut: 2000000n, minOut: 1990000n, slippageBps: 50, hops: [{ poolKey: '3field', tokenInId: '1field', tokenOutId: '2field' }], quotedAt: 1, expiresAt: 60001, protocolRevision: 1 }
function session() {
  const client = {
    transport: { config: { network: 'testnet' } },
    tokenData: vi.fn(async (name: string) => name === 'B' ? offer.to : token),
    resolveDexImports: vi.fn(async () => ({ 'a.aleo': 'program a.aleo;' })),
    getBalances: vi.fn(async () => ({ '1field': { private: 2000000n }, '2field': { private: 2000000n } })),
    quote: vi.fn(async (p: any) => p.from === '2field' ? { ...offer, from: offer.to, to: token } : offer),
    swap: vi.fn(async () => ({ transactionId: 'at1', tokenInId: token.id, tokenOutId: offer.to.id })),
  }
  vi.mocked(loadSession).mockResolvedValue({ client, network: 'testnet' } as any)
  return client
}
beforeEach(() => vi.clearAllMocks())
describe('CLI quote handoff', () => {
  it('dry-runs a swap without spending and prints the quoted floor', async () => {
    const client = session()
    await swapMain(['--from', 'A', '--to', 'B', '--amount', '1', '--json'])
    expect(client.swap).not.toHaveBeenCalled()
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ submitted: false, quote: { minOut: 1990000n } })
  })
  it('passes the accepted quote unchanged when execution is requested', async () => {
    const client = session()
    await swapMain(['--from', 'A', '--to', 'B', '--amount', '1', '--execute', '--no-claim', '--json'])
    expect(client.swap).toHaveBeenCalledWith({ quote: offer, imports: { 'a.aleo': 'program a.aleo;' } })
  })
  it('dry-runs concurrent swaps without spending', async () => {
    const client = session()
    await concurrentMain(['--swap', 'A:B:1', '--swap', 'B:A:1', '--json'])
    expect(client.quote).toHaveBeenCalledTimes(2)
    expect(client.swap).not.toHaveBeenCalled()
  })
})


describe('CLI explicit share input', () => {
  const multiplier = { value: '1.25', decimals: 8 }
  function shareSession() {
    const client = session()
    client.transport.config.network = 'mainnet'
    vi.mocked(loadSession).mockResolvedValue({ client, network: 'mainnet' } as any)
    const sharesToken = { ...token, decimals: 8, underlyingProgram: 'shield_arc22_nvdax.aleo' }
    client.tokenData.mockImplementation(async (name: string) => name === 'B' ? offer.to : sharesToken)
    client.getBalances.mockResolvedValue({ '1field': { private: 200000000n } } as any)
    const shareOffer = { ...offer, network: 'mainnet', from: sharesToken, amountIn: 80000000n, xstockShares: { shares: '1', multiplier } }
    client.quote.mockResolvedValue(shareOffer)
    return { client, shareOffer }
  }
  it('dry-runs shares through the ordinary quote path as an exact raw debit', async () => {
    const { client } = shareSession()
    await swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--json'])
    expect(client.quote).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ from: '1field', to: 'B', amountIn: { shares: '1' } }))
    expect(client.swap).not.toHaveBeenCalled()
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ quote: { amountIn: 80000000n }, shareIntent: { shares: '1', multiplier } })
  })
  it('hands the share quote to swap unchanged, so the SDK re-checks its multiplier', async () => {
    const { client, shareOffer } = shareSession()
    await swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])
    expect(client.swap).toHaveBeenCalledExactlyOnceWith({ quote: shareOffer, imports: { 'a.aleo': 'program a.aleo;' }, onProgress: expect.any(Function) })
  })
  it('re-reads the private balance immediately before proving and refuses when the record was spent', async () => {
    const { client } = shareSession()
    // Funded during preparation, spent by another process before proving starts.
    client.getBalances.mockResolvedValueOnce({ '1field': { private: 200000000n } } as any)
      .mockResolvedValue({ '1field': { private: 0n } } as any)
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/less than/)
    expect(client.getBalances).toHaveBeenCalledTimes(2)
    expect(client.swap).not.toHaveBeenCalled()
  })
  it('re-reads the private balance after proving and aborts before broadcast when the record was spent', async () => {
    const { client } = shareSession()
    let broadcast = false
    client.swap.mockImplementation(async (options: any) => {
      // The input is spent elsewhere while the proof is being built.
      client.getBalances.mockResolvedValue({ '1field': { private: 0n } } as any)
      await options.onProgress({ type: 'transaction-prepared', transactionId: 'at1', transaction: {} })
      broadcast = true
      return { transactionId: 'at1', tokenInId: token.id, tokenOutId: offer.to.id }
    })
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/less than/)
    expect(client.getBalances).toHaveBeenCalledTimes(3)
    expect(broadcast).toBe(false)
  })
  it('reports a changed multiplier from the SDK and submits nothing further', async () => {
    const { client } = shareSession()
    client.swap.mockRejectedValue(new XstockMultiplierChangedError('1.25', { value: '1.3' } as any))
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/changed from 1.25 to 1.3/)
    expect(client.swap).toHaveBeenCalledOnce()
  })
  it('stops before quoting when no authority is configured', async () => {
    const { client } = shareSession()
    vi.mocked(requireXstockAuthority).mockImplementationOnce(() => { throw new Error('Share support requires SHIELD_SWAP_XSTOCK_API_URL') })
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--json'])).rejects.toThrow(/SHIELD_SWAP_XSTOCK_API_URL/)
    expect(client.quote).not.toHaveBeenCalled()
  })
  it('rejects a share debit the private balance cannot fund', async () => {
    const { client } = shareSession()
    client.getBalances.mockResolvedValue({ '1field': { private: 79999999n } } as any)
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/less than/)
    expect(client.swap).not.toHaveBeenCalled()
  })
  it('does not consult the authority check for raw amounts', async () => {
    session()
    await swapMain(['--from', 'A', '--to', 'B', '--amount', '1', '--json'])
    expect(requireXstockAuthority).not.toHaveBeenCalled()
  })
})
