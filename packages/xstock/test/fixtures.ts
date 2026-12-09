import { vi } from 'vitest'
import { XstockClient } from '../src/client.js'
import { createInMemoryXstockEvidenceStore } from '../src/evidence.js'
import fixtures from './protocol-fixtures.json'
import type { UiMultiplier } from '../src/amounts.js'

export const NOW = 2000000000000
export const binding = fixtures.registry.data.bindings[0]!
export const observation: UiMultiplier = {
  sourceChain: 'SOLANA', sourceMint: binding.sourceMint, current: '1.25', pendingUpdate: null,
  observedSlot: 100, observedAt: NOW / 1000, evaluatedAt: NOW / 1000, validUntil: NOW / 1000 + 600,
}
export function setup() {
  let now = NOW
  const store = createInMemoryXstockEvidenceStore()
  const outcome = { status: 'ready' as 'ready' | 'blocked', observation: { ...observation } }
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    const result = { binding, outcome: { ...outcome, retryAfterMs: 0, ...(outcome.status === 'blocked' ? { reason: 'activation-pending' } : {}) } }
    const data = url.pathname.endsWith('/registry') ? fixtures.registry.data
      : url.pathname.endsWith('/observations') ? { schemaVersion: 1, registryRevision: fixtures.registry.data.registryRevision, results: { [binding.aleoAssetCode]: result } }
        : { schemaVersion: 1, registryRevision: fixtures.registry.data.registryRevision, network: 'mainnet', tokenKey: binding.tokenKey, result }
    return new Response(JSON.stringify({ data }))
  })
  const config = { baseUrl: 'https://authority.invalid', store, fetch: fetch as typeof globalThis.fetch, now: () => now }
  const client = new XstockClient(config)
  return { client, config, fetch, outcome, store, setNow: (value: number) => { now = value } }
}
export const params = { tokenKey: binding.tokenKey, network: 'mainnet' as const, shares: '1', spendableAtomic: 1000000000n }
