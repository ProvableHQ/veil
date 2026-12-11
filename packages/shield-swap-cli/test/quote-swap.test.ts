import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@provablehq/shield-swap-sdk', async original => ({
  ...await original<typeof import('@provablehq/shield-swap-sdk')>(), quoteShares: vi.fn(),
}))
import { quoteShares } from '@provablehq/shield-swap-sdk'

vi.mock('../src/session.js', () => ({ loadSession: vi.fn(), formatAmount: (n: bigint) => String(n) }))
vi.mock('../src/shared.js', async (original) => ({
  ...await original<typeof import('../src/shared.js')>(),
  run: async (fn: () => Promise<void>) => fn(),
  step: vi.fn(), done: vi.fn(), output: vi.fn(),
}))
vi.mock('../src/xstocks.js', () => ({ loadXstocks: vi.fn() }))
import { loadXstocks } from '../src/xstocks.js'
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
  function shareSession(status: 'ready' | 'reconfirmation-required' = 'ready') {
    const client = session()
    client.transport.config.network = 'mainnet'
    vi.mocked(loadSession).mockResolvedValue({ client, network: 'mainnet' } as any)
    const sharesToken = { ...token, decimals: 8, underlyingProgram: 'shield_arc22_nvdax.aleo' }
    client.tokenData.mockImplementation(async (name: string) => name === 'B' ? offer.to : sharesToken)
    client.getBalances.mockResolvedValue({ '1field': { private: 200000000n } } as any)
    const shareOffer = { ...offer, from: sharesToken, amountIn: 80000000n }
    client.quote.mockResolvedValue(shareOffer)
    const intent = { shares: '1', atomicAmount: 80000000n, generation: 0, context: {
      binding: { bindingId: 'a'.repeat(64), network: 'mainnet', tokenKey: 'shield_arc22_nvdax.aleo/0', aleoAssetCode: 'NVDAX_ALEO', solanaAssetCode: 'NVDAX_SOLANA', decimals: 8, sourceNetwork: 'mainnet-beta', sourceMint: 'A'.repeat(32) },
      observation: { sourceChain: 'SOLANA', sourceMint: 'A'.repeat(32), current: '1.25', pendingUpdate: null, observedSlot: 100, observedAt: Math.floor(Date.now() / 1000), evaluatedAt: Math.floor(Date.now() / 1000), validUntil: Math.floor(Date.now() / 1000) + 600 },
    } }
    const xstocks = { prepare: vi.fn(async () => intent), revalidate: vi.fn(async () => ({ status, prepared: intent })), close: vi.fn(async () => {}) }
    vi.mocked(loadXstocks).mockReturnValue(xstocks as any)
    vi.mocked(quoteShares).mockResolvedValue({ quote: { ...shareOffer, network: 'mainnet' }, intent } as any)
    return { client, xstocks, intent }
  }
  it('dry-runs shares as an exact raw debit without submitting', async () => {
    const { client, xstocks } = shareSession()
    await swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--json'])
    expect(quoteShares).toHaveBeenCalledWith(client, expect.objectContaining({ shares: '1', spendableAtomic: 200000000n }))
    expect(client.quote).not.toHaveBeenCalled()
    expect(client.swap).not.toHaveBeenCalled()
    expect(vi.mocked(output).mock.calls[0]![0]).toMatchObject({ quote: { amountIn: 80000000n }, shareIntent: { shares: '1' } })
  })
  it('refuses submission when revalidation requires another review', async () => {
    const { client, xstocks } = shareSession('reconfirmation-required')
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/changed/)
    expect(xstocks.revalidate).toHaveBeenCalled()
    expect(client.swap).not.toHaveBeenCalled()
  })
  it('submits the reviewed raw quote after successful fresh revalidation', async () => {
    const { client, xstocks } = shareSession()
    await swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])
    expect(xstocks.revalidate).toHaveBeenCalled()
    expect(client.swap).toHaveBeenCalledWith(expect.objectContaining({ quote: expect.objectContaining({ amountIn: 80000000n }) }))
  })
  it('revalidates after proving and aborts before broadcast on a changed multiplier', async () => {
    const { client, xstocks, intent } = shareSession()
    let broadcast = false
    xstocks.revalidate.mockResolvedValueOnce({ status: 'ready', prepared: intent })
      .mockResolvedValueOnce({ status: 'reconfirmation-required', prepared: intent })
    client.swap.mockImplementation(async (options: any) => {
      await options.onProgress({ type: 'transaction-prepared', transactionId: 'at1', transaction: {} })
      broadcast = true
      return { transactionId: 'at1', tokenInId: token.id, tokenOutId: offer.to.id }
    })
    await expect(swapMain(['--from', 'A', '--to', 'B', '--amount-shares', '1', '--execute', '--no-claim', '--json'])).rejects.toThrow(/changed/)
    expect(xstocks.revalidate).toHaveBeenCalledTimes(2)
    expect(broadcast).toBe(false)
    // The evidence database is released even when the swap aborts.
    expect(xstocks.close).toHaveBeenCalledOnce()
  })

})
