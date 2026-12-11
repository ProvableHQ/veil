import { describe, expect, it, vi } from 'vitest'
import { prepare } from '../../src/actions/prepare.js'
import { quote } from '../../src/actions/quote.js'
import { execute } from '../../src/actions/execute.js'
import { shield } from '../../src/actions/shield.js'
import { unshield } from '../../src/actions/unshield.js'
import { resolveTransferRoute } from '../../src/actions/internal/resolveTransferRoute.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'

const marked = 'aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'
const canonical = marked.replace('aleox', 'aleo')
const params = { source: { chain: 'ethereum', asset: 'usdc' }, destination: { chain: 'aleo', asset: 'usdcx' }, amount: '1', recipient: canonical }

describe('ARC-0031 bridge boundaries', () => {
  it.each(['public', 'record', 'private'] as const)('refuses marked recipients in %s mint mode even with a permissive registry', mintMode => {
    const registry = { ...DEFAULT_BRIDGE_REGISTRY, assets: DEFAULT_BRIDGE_REGISTRY.assets.map(asset => ({ ...asset, addressValidationRegex: '.*' })) }
    expect(() => prepare(registry, { ...params, recipient: marked, mintMode })).toThrow('ARC-0031')
  })
  it('rejects a changed saved plan before route-pause reads or wallet requests', async () => {
    const plan = { ...prepare(DEFAULT_BRIDGE_REGISTRY, params), recipient: marked }
    const fetcher = vi.fn()
    expect(() => resolveTransferRoute(DEFAULT_BRIDGE_REGISTRY, plan)).toThrow('ARC-0031')
    await expect(execute(DEFAULT_BRIDGE_REGISTRY, {}, { plan } as any, fetcher)).rejects.toThrow('ARC-0031')
    await expect(quote(DEFAULT_BRIDGE_REGISTRY, {}, { ...params, recipient: marked }, fetcher)).rejects.toThrow('ARC-0031')
    expect(fetcher).not.toHaveBeenCalled()
  })
  it.each([shield, unshield])('rejects explicit exchange recipients before privacy execution', async action => {
    await expect(action(DEFAULT_BRIDGE_REGISTRY, {}, { asset: { chain: 'aleo', asset: 'bat' }, amount: '1', recipient: marked })).rejects.toThrow('ARC-0031')
  })
})
