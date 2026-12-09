import { describe, expect, it, vi } from 'vitest'
import { createClient } from '@provablehq/veil-core'
import { ApiClient } from '../../../src/api/client.js'
import { quoteShares } from '../../../src/actions/swap/quoteShares.js'
import { setup, binding } from '../../../../xstock/test/fixtures.js'

function dex() {
  const api = new ApiClient({ baseUrl: 'https://dex.invalid' })
  const source = { address: '1field', symbol: 'NVDAx', decimals: 8, underlying_program: 'shield_arc22_nvdax.aleo' }
  const target = { address: '2field', symbol: 'USDCx', decimals: 6 }
  vi.spyOn(api, 'getTokens').mockResolvedValue({ data: [source, target] } as any)
  const route = vi.spyOn(api, 'getRoute').mockResolvedValue({ data: { token_in: source.address, token_out: target.address, estimated_amount_out: '1.5', protocol_revision: 1, hops: [{ pool_key: '3field', token_in: source.address, token_out: target.address }] } } as any)
  const request = vi.fn()
  const client = createClient({ transport: { config: { type: 'test', key: 'test', name: 'test', network: 'mainnet', request }, request } })
  return { api, route, client }
}
describe('share quotes', () => {
  it('converts input shares once and leaves raw API output and slippage unchanged', async () => {
    const { client: xstocks } = setup()
    const { api, route, client } = dex()
    const { quote, intent } = await quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })
    expect(intent.atomicAmount).toBe(80000000n)
    expect(quote.amountIn).toBe(80000000n)
    expect(quote.expectedOut).toBe(1500000n)
    expect(quote.minOut).toBe(1492500n)
    expect(route).toHaveBeenCalledWith({ token_in: '1field', token_out: '2field', amount_in: '0.8' })
  })
  it('rejects a token key from a different underlying program before quoting', async () => {
    const { client: xstocks, fetch } = setup()
    const { api, route, client } = dex()
    await expect(quoteShares(client, { api, xstocks, tokenKey: 'other.aleo/0', from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/canonical/)
    expect(route).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
})
