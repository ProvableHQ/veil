import { describe, expect, it } from 'vitest'
import { prepareShareTransfer } from '../../src/actions/prepareShareTransfer.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import { setup, binding } from '../../../xstock/test/fixtures.js'

const source = { chain: 'solana', asset: 'nvdax' }
const destination = { chain: 'aleo', asset: 'nvdax' }
const recipient = `aleo1${'a'.repeat(58)}`

describe('bridge shares', () => {
  it.each([false, true])('keeps protocol amounts raw in either direction (reverse=%s)', async (reverse) => {
    const { client } = setup()
    const { plan, intent } = await prepareShareTransfer(DEFAULT_BRIDGE_REGISTRY, {
      xstocks: client, tokenKey: binding.tokenKey, shares: '1', spendableAtomic: 1000000000n,
      transfer: { source: reverse ? destination : source, destination: reverse ? source : destination, recipient: reverse ? binding.sourceMint : recipient },
    })
    expect(plan.amountIn).toBe('0.8')
    expect(intent.atomicAmount).toBe(80000000n)
    expect(intent.shares).toBe('1')
  })
  it('rejects a symbol alias that names a different mint', async () => {
    const { client } = setup()
    const registry = { ...DEFAULT_BRIDGE_REGISTRY, assets: DEFAULT_BRIDGE_REGISTRY.assets.map((asset) => asset.id === 'solana/nvdax' ? { ...asset, locator: { kind: 'solana-mint' as const, value: 'A'.repeat(32) } } : asset) }
    await expect(prepareShareTransfer(registry, { xstocks: client, tokenKey: binding.tokenKey, shares: '1', spendableAtomic: 1000000000n, transfer: { source, destination, recipient } })).rejects.toThrow(/binding/)
  })
})
