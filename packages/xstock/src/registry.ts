// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { XstockReadError, asXstockReadError } from './errors.js';
import {
  XSTOCK_RETRY_DELAY_MS,
  type XstockBinding,
  type XstockRegistry as RegistryPayload,
} from './protocol.js';
type NetworkType = 'mainnet' | 'testnet';

/** A complete, immutable, validated snapshot. No classification learned from observations. */
export class XstockRegistrySnapshot {
  readonly payload: RegistryPayload;
  private readonly tokens = new Map<string, Readonly<XstockBinding>>();
  private readonly codes = new Map<string, Readonly<XstockBinding>>();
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
  token(key: string, network: NetworkType) {
    return this.tokens.get(`${network}:${key}`);
  }
  code(code: string) {
    return this.codes.get(code);
  }
  matches(binding: XstockBinding): boolean {
    const known = this.token(binding.tokenKey, binding.network);
    return (
      !!known &&
      Object.entries(known).every(([key, value]) => value === binding[key as keyof XstockBinding])
    );
  }
}

/** One fetch at a time; v1 updates must be append-only, so existing bindings never race. */
export class XstockRegistryProvider {
  private snapshot?: XstockRegistrySnapshot;
  private loading?: Promise<XstockRegistrySnapshot>;
  private readonly listeners = new Set<() => void>();
  private retryAt = 0;
  constructor(
    private readonly fetchRegistry: () => Promise<RegistryPayload>,
    private readonly monotonicNow: () => number = () => performance.now()
  ) {}
  get pending() {
    return this.loading !== undefined;
  }
  get retryDeadline() {
    return this.retryAt;
  }
  get current() {
    return this.snapshot;
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  load(): Promise<XstockRegistrySnapshot> {
    return this.snapshot ? Promise.resolve(this.snapshot) : this.refresh();
  }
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
