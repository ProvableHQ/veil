// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { XstockReadError, asXstockReadError } from './errors.js';
import {
  XSTOCK_RETRY_DELAY_MS,
  type XstockBinding,
  type XstockRegistry as RegistryPayload,
} from './protocol.js';
type NetworkType = 'mainnet' | 'testnet';

/**
 * Indexes an immutable registry by canonical token identity and display alias.
 * Copies validated bindings in memory without contacting the metadata authority.
 * @property payload Complete immutable protocol v1 registry response.
 * @example
 * const snapshot = new XstockRegistrySnapshot(registryPayload)
 */
export class XstockRegistrySnapshot {
  readonly payload: RegistryPayload;
  private readonly tokens = new Map<string, Readonly<XstockBinding>>();
  private readonly codes = new Map<string, Readonly<XstockBinding>>();
  /**
   * Builds lookup indexes from an already validated registry.
   * @param payload Complete registry accepted by the runtime protocol schema.
   * @example
   * const snapshot = new XstockRegistrySnapshot(registryPayload)
   */
  constructor(payload: RegistryPayload) {
    const bindings = Object.freeze(
      payload.bindings.map((binding) => Object.freeze({ ...binding }))
    );
    this.payload = Object.freeze({ ...payload, bindings });
    for (const binding of bindings) {
      this.tokens.set(`${binding.network}:${binding.tokenKey}`, binding);
      for (const code of [binding.aleoAssetCode, binding.solanaAssetCode])
        this.codes.set(code, binding);
    }
  }
  /**
   * Resolves a canonical token within an explicit Aleo network.
   * @param key Program/token-index identifier from the authority registry.
   * @param network Aleo network whose binding is requested.
   * @returns The immutable binding, or undefined; absence does not establish ordinary-token identity.
   * @example
   * const binding = snapshot.token('shield_arc22_nvdax.aleo/0', 'mainnet')
   */
  token(key: string, network: NetworkType) {
    return this.tokens.get(`${network}:${key}`);
  }
  /**
   * Resolves an Aleo or Solana display alias to its registered binding.
   * @param code Authority-issued asset code, rather than a token symbol.
   * @returns The immutable binding shared by aliases, or undefined for an unknown code.
   * @example
   * const binding = snapshot.code('NVDAX_ALEO')
   */
  code(code: string) {
    return this.codes.get(code);
  }
  /**
   * Checks every binding field against the accepted registry.
   * @param binding Candidate identity received with an observation.
   * @returns Whether the canonical token, network, source, decimals, and aliases all agree.
   * @example
   * const matches = snapshot.matches(binding)
   */
  matches(binding: XstockBinding): boolean {
    const known = this.token(binding.tokenKey, binding.network);
    return (
      !!known &&
      Object.entries(known).every(([key, value]) => value === binding[key as keyof XstockBinding])
    );
  }
}

/**
 * Coalesces registry requests and accepts only append-only identity updates.
 * Loads the configured authority on first use; failed refreshes retain the accepted registry.
 * @example
 * const provider = new XstockRegistryProvider(fetchRegistry)
 */
export class XstockRegistryProvider {
  private snapshot?: XstockRegistrySnapshot;
  private loading?: Promise<XstockRegistrySnapshot>;
  private readonly listeners = new Set<() => void>();
  private retryAt = 0;
  /**
   * Configures registry loading without requesting metadata.
   * @param fetchRegistry Callback that loads and validates the complete authority registry.
   * @param monotonicNow Clock returning monotonic milliseconds. Defaults to performance.now;
   *   override for deterministic scheduling.
   * @example
   * const provider = new XstockRegistryProvider(fetchRegistry)
   */
  constructor(
    private readonly fetchRegistry: () => Promise<RegistryPayload>,
    private readonly monotonicNow: () => number = () => performance.now()
  ) {}
  /**
   * Reports whether a registry request is already in flight.
   * @returns Whether a new caller can join an existing request.
   * @example
   * const pending = provider.pending
   */
  get pending() {
    return this.loading !== undefined;
  }
  /**
   * Exposes the earliest scheduled retry time after a registry failure.
   * @returns Monotonic milliseconds, or zero when no failure deadline is set.
   * @example
   * const retryAtMs = provider.retryDeadline
   */
  get retryDeadline() {
    return this.retryAt;
  }
  /**
   * Returns the most recently accepted immutable registry.
   * @returns The current snapshot, or undefined before the first successful load.
   * @example
   * const current = provider.current
   */
  get current() {
    return this.snapshot;
  }
  /**
   * Subscribes to completion of registry refreshes.
   * @param listener Callback invoked after a refresh settles; callback errors do not affect acceptance.
   * @returns A disposer that removes this subscription without cancelling in-flight work.
   * @example
   * const unsubscribe = provider.subscribe(() => console.log(provider.current))
   */
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  /**
   * Returns the accepted registry or loads it from the authority.
   * @returns The accepted immutable snapshot, coalescing concurrent initial loads.
   * @throws XstockReadError when the registry cannot be loaded or validated.
   * @example
   * const snapshot = await provider.load()
   */
  load(): Promise<XstockRegistrySnapshot> {
    return this.snapshot ? Promise.resolve(this.snapshot) : this.refresh();
  }
  /**
   * Fetches a complete registry while preserving previously accepted identities.
   * @returns The accepted replacement snapshot; concurrent calls share one request.
   * @throws XstockReadError when fetching fails or an existing binding is removed or remapped.
   * @example
   * const snapshot = await provider.refresh()
   */
  refresh(): Promise<XstockRegistrySnapshot> {
    if (this.loading) return this.loading;
    this.loading = Promise.resolve()
      .then(() => this.fetchRegistry())
      .then((raw) => {
        const next = new XstockRegistrySnapshot(raw);
        for (const binding of this.snapshot?.payload.bindings ?? [])
          if (!next.matches(binding)) throw new XstockReadError('binding-changed');
        this.snapshot = next;
        this.retryAt = 0;
        return next;
      })
      .catch((error: unknown) => {
        this.retryAt = this.monotonicNow() + XSTOCK_RETRY_DELAY_MS;
        throw asXstockReadError(error, 'registry-unavailable');
      })
      .finally(() => {
        this.loading = undefined;
        for (const listener of this.listeners) {
          try {
            listener();
          } catch {
            /* One observer cannot prevent settlement. */
          }
        }
      });
    return this.loading;
  }
}
