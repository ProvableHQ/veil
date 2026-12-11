import { z } from 'zod'
import { xstockRegistryResponseSchema, xstockFreshResponseSchema, xstockBatchResponseSchema, type XstockBinding } from './protocol.js'
import { XstockRegistryProvider } from './registry.js'
import { XstockEvidenceRepository } from './repository.js'
import { createInMemoryXstockEvidenceStore } from './evidence.js'
import { checkSigningObservation } from './signingPolicy.js'
import { XstockReadError, asXstockReadError } from './errors.js'
import { validateXstockContext, parseXstockShares, type XstockAmountContext } from './amounts.js'
import type { XstockEvidenceStore } from './types.js'

/**
 * Configures the trusted Wallet Services protocol v1 endpoint and evidence persistence.
 * @property baseUrl Wallet Services origin; there is no implicit metadata authority.
 * @property store Shared durable transactional source evidence store. Required for share
 *   preparation; defaults to in-memory evidence for display only when omitted.
 * @property fetch Fetch implementation. Defaults to globalThis.fetch.
 * @property headers Optional authority authentication headers. Defaults to none.
 * @property now Current Unix milliseconds. Defaults to Date.now.
 * @example
 * const config: XstockClientConfig = { baseUrl: 'https://wallet-services.example', store }
 */
export type XstockClientConfig = {
  baseUrl: string
  store?: XstockEvidenceStore
  fetch?: typeof globalThis.fetch
  headers?: Record<string, string>
  now?: () => number
}

/**
 * Preserves a reviewed share intent independently of its rounded atomic debit.
 * @property context Immutable authoritative binding and accepted observation.
 * @property generation Nonnegative safe-integer recovery generation that prevents reuse after recovery.
 * @property shares Original decimal share input; never reconstructed from a rounded debit.
 * @property atomicAmount Positive u128 raw atomic debit used by transactions and quotes.
 * @example
 * const intent: PreparedXstockAmount = await xstocks.prepare({ tokenKey, network: 'mainnet', shares: '1', spendableAtomic: 100000000n })
 */
export type PreparedXstockAmount = Readonly<{
  context: XstockAmountContext
  generation: number
  shares: string
  atomicAmount: bigint
}>

/**
 * Defines the token identity, entered shares, and source account balance for preparation.
 * @property tokenKey Canonical Aleo program/token index from the trusted registry.
 * @property network Explicit Aleo deployment network; protocol v1 bindings support mainnet.
 * @property shares Positive decimal input of at most 1024 characters, rounded down to atomic units.
 * @property spendableAtomic Nonnegative bigint atomic balance available to the source account.
 * @example
 * const params: PrepareAmountParameters = { tokenKey, network: 'mainnet', shares: '1', spendableAtomic: 100000000n }
 */
type PrepareAmountParameters = {
  tokenKey: string
  network: 'mainnet' | 'testnet'
  shares: string
  spendableAtomic: bigint
}

/**
 * Reports whether refreshed evidence preserves the reviewed factor and atomic debit.
 * @property status Requires a new quote and review when the factor or debit changed.
 * @property prepared Refreshed intent to retain for the next authorization check.
 * @example
 * const result: AmountRevalidation = await xstocks.revalidate(intent, spendableAtomic)
 */
type AmountRevalidation = {
  status: 'ready' | 'reconfirmation-required'
  prepared: PreparedXstockAmount
}

/**
 * Reads authoritative identities and multipliers without changing transaction units.
 * Shares use exact integer arithmetic. Source evidence is ordered across accounts and aliases;
 * missing or blocked observations never become factor one. Read methods contact the configured
 *   metadata authority and may persist evidence. No method signs or submits a transaction.
 * @example
 * const xstocks = new XstockClient({ baseUrl: walletServicesUrl, store })
 * const intent = await xstocks.prepare({ tokenKey: 'shield_arc22_nvdax.aleo/0', network: 'mainnet', shares: '1', spendableAtomic: 100000000n })
 */
export class XstockClient {
  private readonly prepared = new WeakSet<PreparedXstockAmount>()
  private readonly now: () => number
  private readonly registry: XstockRegistryProvider
  private readonly evidence: XstockEvidenceRepository

  /**
   * Configures the authority and persistence without making requests or requesting a signature.
   * @param config Explicit trusted endpoint, optional HTTP settings, and shared durable store.
   * @example
   * const client = new XstockClient({ baseUrl: walletServicesUrl, store })
   */
  constructor(private readonly config: XstockClientConfig) {
    this.config = { ...config, headers: config.headers && { ...config.headers } }
    this.now = config.now ?? Date.now
    this.registry = new XstockRegistryProvider(async () => this.request('registry', {}, xstockRegistryResponseSchema))
    this.evidence = new XstockEvidenceRepository(config.store ?? createInMemoryXstockEvidenceStore(), this.now)
  }

  /**
   * Resolves a canonical token key from the validated registry.
   * Loads metadata from the configured authority on first use and caches the accepted registry.
   * @param tokenKey Canonical Aleo program/token index, never a display symbol.
   * @param network Aleo deployment network.
   * @returns The binding, or undefined for an unregistered token; absence does not assert ordinary identity.
   * @throws When the authority is unavailable or returns an invalid registry.
   * @example
   * const binding = await xstocks.binding('shield_arc22_nvdax.aleo/0', 'mainnet')
   */
  async binding(tokenKey: string, network: 'mainnet' | 'testnet'): Promise<Readonly<XstockBinding> | undefined> {
    return (await this.registry.load()).token(tokenKey, network)
  }

  /**
   * Reads display evidence and applies durable ordering before exposing a multiplier.
   * Contacts the configured authority and may commit evidence to the shared store.
   * @param tokenKey Canonical Aleo token key from the authority registry.
   * @param network Aleo deployment network.
   * @returns Valid display context; never promotes a pending update locally.
   * @throws When identity, evidence, persistence, or freshness is unavailable or invalid.
   * @example
   * const context = await xstocks.display('shield_arc22_nvdax.aleo/0', 'mainnet')
   */
  async display(tokenKey: string, network: 'mainnet' | 'testnet'): Promise<XstockAmountContext> {
    const registry = await this.registry.load()
    const binding = registry.token(tokenKey, network)
    if (!binding) throw new XstockReadError('unsupported')
    // Synchronize durable ordering before requesting source evidence.
    const before = await this.evidence.read(binding)
    const response = await this.request('observations', { assetCodes: binding.aleoAssetCode }, xstockBatchResponseSchema)
    const entries = Object.entries(response.results)
    if (entries.length !== 1 || entries[0]![0] !== binding.aleoAssetCode) throw new XstockReadError('invalid')
    const result = entries[0]![1]
    if (!result.binding || result.binding.bindingId !== binding.bindingId || !registry.matches(result.binding)) throw new XstockReadError('binding-changed')
    if (result.outcome.status === 'unavailable') throw new XstockReadError('unavailable')
    await this.evidence.accept(binding, { status: result.outcome.status, observation: result.outcome.observation }, before.generation)
    const current = await this.evidence.read(binding)
    if (current.generation !== before.generation) throw new XstockReadError('reset')
    if (current.evidence?.status !== 'ready') throw new XstockReadError('activation-pending')
    return validateXstockContext({ binding, observation: current.evidence.observation }, this.now())
  }

  /**
   * Prepares an exact share debit using identity-bound fresh evidence and shared persistence.
   * Contacts the metadata authority and commits source evidence before returning.
   * Pending issuer updates block preparation because these APIs carry no execution-enforced expiry.
   * @param params Canonical token identity, share input, and currently spendable atomic balance.
   * @returns Immutable review intent containing the original shares and raw debit.
   * @throws When persistence is absent, evidence is unusable, shares exceed spendability, or the
   *   debit cannot fit u128.
   * @example
   * const intent = await xstocks.prepare({ tokenKey, network: 'mainnet', shares: '1.5', spendableAtomic })
   */
  async prepare(params: PrepareAmountParameters): Promise<PreparedXstockAmount> {
    return this.prepareInternal({ ...params })
  }

  /**
   * Revalidates the original share intent after quote or review waits.
   * Contacts the configured authority and commits refreshed source evidence without signing.
   * Call immediately before authorization, and again after any further wait. A changed factor
   * requires another review even when both factors round to the same atomic debit.
   * @param prepared Previously reviewed intent returned by this same client instance; copied or
   *   deserialized intents are rejected.
   * @param spendableAtomic Latest nonnegative bigint atomic balance available to the same source
   *   account and token.
   * @returns The refreshed intent and whether the host must rebuild its quote and request review.
   * @throws When the intent belongs to another instance, evidence regresses, identity or recovery
   *   generation changes, or spendability is insufficient.
   * @example
   * const result = await xstocks.revalidate(intent, spendableAtomic)
   * if (result.status !== 'ready') throw new Error('Rebuild the quote and review again')
   */
  async revalidate(prepared: PreparedXstockAmount, spendableAtomic: bigint): Promise<AmountRevalidation> {
    if (!this.prepared.has(prepared)) throw new Error('Share intent must originate from this xStock client')
    const { binding } = prepared.context
    const next = await this.prepareInternal({ tokenKey: binding.tokenKey, network: binding.network, shares: prepared.shares, spendableAtomic }, prepared)
    const sameFactor = equalDecimal(prepared.context.observation.current, next.context.observation.current)
    return { status: sameFactor && next.atomicAmount === prepared.atomicAmount ? 'ready' : 'reconfirmation-required', prepared: next }
  }

  private async prepareInternal(params: PrepareAmountParameters, reviewed?: PreparedXstockAmount): Promise<PreparedXstockAmount> {
    if (typeof params.shares !== 'string' || params.shares.length > 1024 || !/^\d+(?:\.\d+)?$/.test(params.shares) || !/[1-9]/.test(params.shares)) throw new Error('Expected a positive decimal share amount')
    if (typeof params.spendableAtomic !== 'bigint' || params.spendableAtomic < 0n) throw new Error('Expected a non-negative spendable atomic bigint balance')
    if (!this.config.store) throw new XstockReadError('persistence-required')
    const registry = await this.registry.load()
    const binding = registry.token(params.tokenKey, params.network)
    if (!binding) throw new XstockReadError('unsupported')
    // Synchronize durable ordering before requesting source evidence.
    const before = await this.evidence.read(binding)
    if (reviewed && (reviewed.context.binding.bindingId !== binding.bindingId || reviewed.generation !== before.generation)) throw new XstockReadError('binding-changed')
    const floor = Math.max(before.evidence?.observation.observedSlot ?? 0, reviewed?.context.observation.observedSlot ?? 0)
    const response = await this.request('observation', {
      network: params.network, tokenKey: params.tokenKey, bindingId: binding.bindingId, minObservedSlot: String(floor),
    }, xstockFreshResponseSchema)
    if (response.network !== params.network || response.tokenKey !== params.tokenKey ||
        !response.result.binding || !registry.matches(response.result.binding)) throw new XstockReadError('binding-changed')
    const outcome = response.result.outcome
    if (outcome.status === 'unavailable') throw new XstockReadError(outcome.reason === 'below-floor' ? 'regressed' : 'unavailable')
    // Commit blocks and slot floors before checking whether conversion is permitted.
    await this.evidence.accept(binding, { status: outcome.status, observation: outcome.observation }, before.generation)
    const current = await this.evidence.read(binding)
    const observation = checkSigningObservation(outcome.observation, current, { generation: before.generation, floor }, this.now())
    const context = Object.freeze({ binding, observation })
    // Derive the debit from the original shares, then retain both for review.
    const atomicAmount = parseXstockShares(params.shares, context, this.now())
    if (atomicAmount > params.spendableAtomic) throw new Error('Insufficient spendable atomic balance')
    const prepared = Object.freeze({ context, generation: current.generation, shares: params.shares, atomicAmount })
    this.prepared.add(prepared)
    return prepared
  }

  private async request<T>(path: string, query: Record<string, string>, schema: z.ZodType<{ data: T }>): Promise<T> {
    const url = new URL(`${this.config.baseUrl.replace(/\/+$/, '')}/common/xstocks/${path}`)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        (async () => {
          const response = await (this.config.fetch ?? globalThis.fetch)(url, { headers: this.config.headers, signal: controller.signal, cache: 'no-store' })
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
}

/** Compares positive decimal factors without converting them to binary floating point. */
function equalDecimal(a: string, b: string): boolean {
  const normalize = (value: string) => value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value
  return normalize(a) === normalize(b)
}
