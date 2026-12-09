import { vi } from 'vitest'
import { XstockClient } from '../src/client.js'
import { createInMemoryXstockEvidenceStore } from '../src/evidence.js'
import fixtures from './protocol-fixtures.json'
import type { UiMultiplier } from '../src/amounts.js'

/**
 * Supplies a fixed Unix millisecond clock for deterministic evidence tests.
 * @example
 * const nowMs = NOW
 */
export const NOW = 2000000000000
/**
 * Selects the pinned producer NVDAx identity used by shared consumer fixtures.
 * @example
 * const tokenKey = binding.tokenKey
 */
export const binding = fixtures.registry.data.bindings[0]!
/**
 * Supplies a valid finalized source observation with a 1.25 display factor.
 * @example
 * const factor = observation.current
 */
export const observation: UiMultiplier = {
  sourceChain: 'SOLANA', sourceMint: binding.sourceMint, current: '1.25', pendingUpdate: null,
  observedSlot: 100, observedAt: NOW / 1000, evaluatedAt: NOW / 1000, validUntil: NOW / 1000 + 600,
}
/**
 * Creates an isolated authority fixture, evidence store, and controllable clock.
 * @returns The reader and controls used to test freshness, ordering, and conversion failures without a network.
 * @example
 * const { client, outcome } = setup()
 */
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
/**
 * Supplies one-share preparation input with a nonnegative bigint atomic balance.
 * @example
 * const intent = await setup().client.prepare(params)
 */
export const params = { tokenKey: binding.tokenKey, network: 'mainnet' as const, shares: '1', spendableAtomic: 1000000000n }
