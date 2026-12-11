import { asXstockReadError } from '../errors.js'
import type { XstockBinding, XstockRegistry } from './protocol.js'

/**
 * Indexes an immutable registry by canonical token and network.
 * Copies validated bindings in memory without contacting the metadata authority.
 * @example
 * const snapshot = new XstockRegistrySnapshot(registryPayload)
 */
export class XstockRegistrySnapshot {
  private readonly tokens = new Map<string, Readonly<XstockBinding>>()

  /**
   * Copies a complete validated registry into token lookup entries.
   * @param payload Registry accepted by the protocol schema before construction.
   * @example
   * const snapshot = new XstockRegistrySnapshot(registryPayload)
   */
  constructor(payload: XstockRegistry) {
    for (const binding of payload.bindings) {
      this.tokens.set(`${binding.network}:${binding.tokenKey}`, Object.freeze({ ...binding }))
    }
  }

  /**
   * Resolves a canonical token within an explicit Aleo network.
   * @param key Program/token-index identifier from the authority registry.
   * @param network Aleo network whose binding is requested.
   * @returns The immutable binding, or undefined; absence does not establish ordinary identity.
   * @example
   * const binding = snapshot.token('shield_arc22_nvdax.aleo/0', 'mainnet')
   */
  token(key: string, network: 'mainnet' | 'testnet'): Readonly<XstockBinding> | undefined {
    return this.tokens.get(`${network}:${key}`)
  }

  /**
   * Checks every binding field against the accepted registry.
   * @param binding Candidate identity received with an observation.
   * @returns Whether the token, network, source, decimals, and aliases agree.
   * @example
   * const matches = snapshot.matches(binding)
   */
  matches(binding: XstockBinding): boolean {
    const known = this.token(binding.tokenKey, binding.network)
    return !!known && Object.entries(known).every(([key, value]) => value === binding[key as keyof XstockBinding])
  }
}

/**
 * Coalesces initial registry loading and retains the accepted immutable snapshot.
 * Failed loads can be retried; no polling, subscriptions, or implicit refresh occurs.
 * @example
 * const provider = new XstockRegistryProvider(fetchRegistry)
 */
export class XstockRegistryProvider {
  private snapshot?: XstockRegistrySnapshot
  private loading?: Promise<XstockRegistrySnapshot>

  /**
   * Configures registry loading without requesting metadata.
   * @param fetchRegistry Callback that loads and validates the complete authority registry.
   * @example
   * const provider = new XstockRegistryProvider(fetchRegistry)
   */
  constructor(private readonly fetchRegistry: () => Promise<XstockRegistry>) {}

  /**
   * Returns the accepted registry or loads it once from the authority.
   * @returns The immutable snapshot, sharing one request across concurrent initial callers.
   * @throws XstockReadError when the registry cannot be loaded or validated.
   * @example
   * const snapshot = await provider.load()
   */
  load(): Promise<XstockRegistrySnapshot> {
    if (this.snapshot) return Promise.resolve(this.snapshot)
    return this.loading ??= Promise.resolve().then(this.fetchRegistry)
      .then(raw => this.snapshot = new XstockRegistrySnapshot(raw))
      .catch((error: unknown) => { throw asXstockReadError(error, 'registry-unavailable') })
      .finally(() => { this.loading = undefined })
  }
}
