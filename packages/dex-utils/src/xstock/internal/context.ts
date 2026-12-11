import { z } from 'zod'
import { xstockRegistryResponseSchema, xstockFreshResponseSchema, xstockBatchResponseSchema } from './protocol.js'
import { XstockRegistryProvider } from './registry.js'
import { XstockEvidenceRepository } from './repository.js'
import { createInMemoryXstockEvidenceStore } from './evidence.js'
import { checkSigningObservation } from './signingPolicy.js'
import { toMultiplier } from './multiplier.js'
import { XstockReadError, asXstockReadError } from '../errors.js'
import { assertXstockMultiplierUsable } from '../utils/shares.js'
import type { XstockEvidenceStore, XstockMultiplier } from '../types.js'

/**
 * Configures the trusted Wallet Services protocol v1 authority and evidence persistence.
 * @property baseUrl Wallet Services origin. Required: there is no implicit metadata authority.
 * @property store Shared durable transactional evidence store. Required for signing-grade
 *   readings (share transactions); defaults to in-memory evidence, which supports display only.
 * @property fetch Fetch implementation. Defaults to globalThis.fetch.
 * @property headers Authority authentication headers. Defaults to none.
 * @property now Clock returning Unix milliseconds. Defaults to Date.now; override for deterministic tests.
 * @example
 * const config: XstockActionsConfig = { baseUrl: 'https://wallet-services.example', store }
 */
export type XstockActionsConfig = {
  baseUrl: string
  store?: XstockEvidenceStore
  fetch?: typeof globalThis.fetch
  headers?: Record<string, string>
  now?: () => number
}

/**
 * Holds one decorator's authority wiring: the coalesced registry, ordered evidence, and clock.
 * Created by xstockActions and passed to actions as `xstock`; its members are internal wiring,
 * not a caller API.
 * @property now Clock in Unix milliseconds shared by every freshness check.
 * @property durable Whether a caller-supplied store backs the evidence; false means display only.
 * @property registry Coalesced registry loader.
 * @property evidence Ordered evidence repository over the configured store.
 * @property request Performs one validated authority request.
 */
export type XstockContext = Readonly<{
  now: () => number
  durable: boolean
  registry: XstockRegistryProvider
  evidence: XstockEvidenceRepository
  request: <T>(path: string, query: Record<string, string>, schema: z.ZodType<{ data: T }>) => Promise<T>
}>

/** Identifies the reviewed reading a signing-grade refresh must not regress below. */
export type ReviewedReading = Pick<XstockMultiplier, 'bindingId' | 'generation' | 'observedSlot'>

/**
 * Builds the authority wiring that xstockActions attaches to a client.
 * Applies when another package's decorator threads `xstock` into its own actions; application
 * code uses xstockActions instead. Contacts neither the authority nor the store.
 * @param config Trusted authority origin, evidence store, and optional HTTP settings.
 * @returns Wiring to pass as `xstock` to xStock actions.
 * @throws When `baseUrl` is missing.
 * @example
 * const xstock = createXstockContext({ baseUrl: walletServicesUrl, store })
 * const multiplier = await getXstockMultiplier(client, { token: 'shield_arc22_nvdax.aleo', xstock })
 */
export function createXstockContext(config: XstockActionsConfig): XstockContext {
  if (!config || typeof config.baseUrl !== 'string' || !config.baseUrl) {
    throw new Error('xStock actions require a baseUrl naming the trusted Wallet Services authority')
  }
  // Copy caller-owned settings so later mutation cannot retarget the authority.
  const baseUrl = config.baseUrl.replace(/\/+$/, '')
  const headers = config.headers && { ...config.headers }
  const fetcher = config.fetch
  const now = config.now ?? Date.now

  const request = async <T>(path: string, query: Record<string, string>, schema: z.ZodType<{ data: T }>): Promise<T> => {
    const url = new URL(`${baseUrl}/common/xstocks/${path}`)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        (async () => {
          const response = await (fetcher ?? globalThis.fetch)(url, { headers, signal: controller.signal, cache: 'no-store' })
          if (!response.ok) throw new XstockReadError(response.status === 409 ? 'binding-changed' : 'unavailable')
          return schema.parse(await response.json()).data
        })().catch((error: unknown) => {
          // Report malformed bodies as invalid metadata and transport failures as
          // unavailable, so every request failure carries an XstockReadError reason.
          throw asXstockReadError(error, error instanceof z.ZodError || error instanceof SyntaxError ? 'invalid' : 'unavailable')
        }),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new XstockReadError('unavailable')) }, 10000) }),
      ])
    } finally { clearTimeout(timer) }
  }

  return Object.freeze({
    now,
    durable: config.store !== undefined,
    registry: new XstockRegistryProvider(async () => request('registry', {}, xstockRegistryResponseSchema)),
    evidence: new XstockEvidenceRepository(config.store ?? createInMemoryXstockEvidenceStore(), now),
    request,
  })
}

/**
 * Reads display evidence and applies durable ordering before exposing a multiplier.
 * Contacts the authority and may commit evidence; never promotes a pending update locally.
 */
export async function readDisplayMultiplier(context: XstockContext, network: 'mainnet' | 'testnet', tokenKey: string): Promise<XstockMultiplier> {
  const registry = await context.registry.load()
  const binding = registry.token(tokenKey, network)
  if (!binding) throw new XstockReadError('unsupported')
  // Synchronize durable ordering before requesting source evidence.
  const before = await context.evidence.read(binding)
  const response = await context.request('observations', { assetCodes: binding.aleoAssetCode }, xstockBatchResponseSchema)
  const entries = Object.entries(response.results)
  if (entries.length !== 1 || entries[0]![0] !== binding.aleoAssetCode) throw new XstockReadError('invalid')
  const result = entries[0]![1]
  if (!result.binding || result.binding.bindingId !== binding.bindingId || !registry.matches(result.binding)) throw new XstockReadError('binding-changed')
  if (result.outcome.status === 'unavailable') throw new XstockReadError('unavailable')
  await context.evidence.accept(binding, { status: result.outcome.status, observation: result.outcome.observation }, before.generation)
  const current = await context.evidence.read(binding)
  if (current.generation !== before.generation) throw new XstockReadError('reset')
  if (current.evidence?.status !== 'ready') throw new XstockReadError('activation-pending')
  return assertXstockMultiplierUsable(toMultiplier(binding, current.evidence.observation, current.generation), context.now())
}

/**
 * Reads identity-bound fresh evidence suitable for deriving a transaction amount.
 * Requires a durable store, evidence at most thirty seconds old, and no pending issuer update,
 * because the transaction itself carries no multiplier the chain could enforce.
 */
export async function readSigningMultiplier(
  context: XstockContext, network: 'mainnet' | 'testnet', tokenKey: string, reviewed?: ReviewedReading,
): Promise<XstockMultiplier> {
  if (!context.durable) throw new XstockReadError('persistence-required')
  const registry = await context.registry.load()
  const binding = registry.token(tokenKey, network)
  if (!binding) throw new XstockReadError('unsupported')
  // Synchronize durable ordering before requesting source evidence.
  const before = await context.evidence.read(binding)
  if (reviewed && (reviewed.bindingId !== binding.bindingId || reviewed.generation !== before.generation)) throw new XstockReadError('binding-changed')
  const floor = Math.max(before.evidence?.observation.observedSlot ?? 0, reviewed?.observedSlot ?? 0)
  const response = await context.request('observation', {
    network, tokenKey, bindingId: binding.bindingId, minObservedSlot: String(floor),
  }, xstockFreshResponseSchema)
  if (response.network !== network || response.tokenKey !== tokenKey ||
      !response.result.binding || !registry.matches(response.result.binding)) throw new XstockReadError('binding-changed')
  const outcome = response.result.outcome
  if (outcome.status === 'unavailable') throw new XstockReadError(outcome.reason === 'below-floor' ? 'regressed' : 'unavailable')
  // Commit blocks and slot floors before checking whether conversion is permitted.
  await context.evidence.accept(binding, { status: outcome.status, observation: outcome.observation }, before.generation)
  const current = await context.evidence.read(binding)
  const observation = checkSigningObservation(outcome.observation, current, { generation: before.generation, floor }, context.now())
  return toMultiplier(binding, observation, current.generation)
}
