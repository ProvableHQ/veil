import { vi } from 'vitest'
import { xstockActions } from '../../src/xstock/decorators/xstockActions.js'
import { createInMemoryXstockEvidenceStore } from '../../src/xstock/internal/evidence.js'
import fixtures from './protocol-fixtures.json'
import type { UiMultiplier } from '../../src/xstock/internal/protocol.js'
import type { XstockActionsConfig } from '../../src/xstock/internal/context.js'
import type { XstockEvidenceStore } from '../../src/xstock/types.js'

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
 * Builds a minimal client whose transport names an Aleo network.
 * @param network Network the transport reports. Defaults to mainnet, the only network with bindings.
 * @returns An object satisfying the transport half of an xStock action client.
 * @example
 * const base = transportClient('testnet')
 */
export function transportClient(network = 'mainnet') {
  return { transport: { config: { network } } } as { transport: any }
}
/**
 * Creates an isolated authority fixture, evidence store, and controllable clock.
 * @returns A client extended with xstockActions, plus controls for freshness, ordering, and
 *   conversion failures without a network.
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
  const config: XstockActionsConfig & { store: XstockEvidenceStore; fetch: typeof globalThis.fetch } =
    { baseUrl: 'https://authority.invalid', store, fetch: fetch as typeof globalThis.fetch, now: () => now }
  const client = extend(config)
  return { client, config, fetch, outcome, store, setNow: (value: number) => { now = value } }
}
/**
 * Extends a fresh transport client with xstockActions, as `client.extend()` would.
 * @param config Authority and store configuration for the new decorator.
 * @param network Network the transport reports. Defaults to mainnet.
 * @returns The transport client merged with the xStock actions.
 * @example
 * const other = extend(config)
 */
export function extend(config: XstockActionsConfig, network = 'mainnet') {
  const base = transportClient(network)
  return { ...base, ...xstockActions(config)(base) }
}
/**
 * Names the pinned token by program id, as a caller would.
 * @example
 * const multiplier = await setup().client.getXstockMultiplier({ token })
 */
export const token = binding.tokenKey.split('/')[0]!
