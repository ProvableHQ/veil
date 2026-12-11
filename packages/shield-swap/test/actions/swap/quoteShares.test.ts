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
  it('rejects a network switch during share preparation before requesting a route', async () => {
    const { client: xstocks } = setup()
    const { api, route, client } = dex()
    const prepare = xstocks.prepare.bind(xstocks)
    vi.spyOn(xstocks, 'prepare').mockImplementation(async params => {
      const intent = await prepare(params)
      client.transport.config.network = 'testnet'
      return intent
    })
    await expect(quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/network.*changed/)
    expect(route).not.toHaveBeenCalled()
  })
  it('rejects a network switch while loading token metadata', async () => {
    const { client: xstocks, fetch } = setup()
    const { api, client } = dex()
    vi.mocked(api.getTokens).mockImplementationOnce(async () => {
      client.transport.config.network = 'testnet'
      return { data: [
        { address: '1field', symbol: 'NVDAx', decimals: 8, underlying_program: 'shield_arc22_nvdax.aleo' },
      ] } as any
    })
    await expect(quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/network.*changed/)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('rejects an API origin change during multiplier lookup', async () => {
    const { client: xstocks } = setup()
    const { api, route, client } = dex()
    const prepare = xstocks.prepare.bind(xstocks)
    vi.spyOn(xstocks, 'prepare').mockImplementation(async params => {
      const intent = await prepare(params)
      vi.spyOn(api, 'baseUrl', 'get').mockReturnValue('https://other.invalid')
      return intent
    })
    await expect(quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/API origin changed/)
    expect(route).not.toHaveBeenCalled()
  })
  it('rejects a network switch during route loading', async () => {
    const { client: xstocks } = setup()
    const { api, route, client } = dex()
    route.mockImplementation(async () => {
      client.transport.config.network = 'testnet'
      return { data: { token_in: '1field', token_out: '2field', estimated_amount_out: '1.5', protocol_revision: 1,
        hops: [{ pool_key: '3field', token_in: '1field', token_out: '2field' }] } } as any
    })
    await expect(quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/network/i)
  })

  it('rejects conflicting DEX decimals before requesting a route', async () => {
    const { client: xstocks } = setup()
    const { api, route, client } = dex()
    vi.mocked(api.getTokens).mockResolvedValue({ data: [
      { address: '1field', symbol: 'NVDAx', decimals: 6, underlying_program: 'shield_arc22_nvdax.aleo' },
    ] } as any)
    await expect(quoteShares(client, { api, xstocks, tokenKey: binding.tokenKey, from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n })).rejects.toThrow(/decimals conflict/)
    expect(route).not.toHaveBeenCalled()
  })

})
