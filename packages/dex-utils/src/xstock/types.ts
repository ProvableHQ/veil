// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import type { UiMultiplier } from './internal/protocol.js';
import type { XstockBinding } from './internal/protocol.js';

/**
 * Supplies a caller-sourced multiplier for pure share arithmetic.
 * The caller owns its freshness; no expiry or identity is attached.
 * @property value Exact positive decimal factor, at most 1024 characters (for example `'1.0234'`).
 * @property decimals Atomic decimal exponent of the token, an integer from 0 through 255.
 * @example
 * const factor: XstockFactor = { value: '1.0234', decimals: 8 }
 */
export type XstockFactor = Readonly<{ value: string; decimals: number }>;

/**
 * Carries a share input with the multiplier that sized its raw amount.
 * Plain data: an SDK attaches it to the quote or plan it returns so the same amount can be
 * confirmed before signing. Safe to store and to pass between processes.
 * @property shares Original positive decimal share input; never reconstructed from the rounded amount.
 * @property multiplier Authority reading, or caller-sourced `{ value, decimals }` factor, applied
 *   exactly once to derive the raw amount.
 * @example
 * const reviewed: XstockShares = { shares: '1', multiplier: { value: '1.25', decimals: 8 } }
 */
export type XstockShares = Readonly<{ shares: string; multiplier: XstockMultiplier | XstockFactor }>;

/**
 * States an amount in displayed xStock shares, for an action that also accepts raw units.
 * @property shares Positive decimal share quantity of at most 1024 characters; rounded down to
 *   atomic units exactly once.
 * @property multiplier Reading or `{ value, decimals }` factor to size the amount with. Defaults
 *   to a fresh signing-grade reading from the configured authority. Supply one when the caller
 *   sourced or already reviewed the factor; the action that signs still rechecks it.
 * @example
 * const amount: XstockShareAmount = { shares: '1.5' }
 */
export type XstockShareAmount = { shares: string; multiplier?: XstockMultiplier | XstockFactor | undefined };

/**
 * Carries one authoritative multiplier reading as plain, JSON-serializable data.
 * Returned by getXstockMultiplier; safe to store, send to another process, and pass back
 * to checkXstockMultiplier or the share helpers. Times use Unix seconds.
 * @property network Aleo network of the token; protocol v1 supports mainnet only.
 * @property token Canonical Aleo program and token index, such as `shield_arc22_nvdax.aleo/0`.
 * @property bindingId Authority identity hash that ties the token to its Solana source.
 * @property decimals Atomic decimal exponent, fixed to eight in protocol v1.
 * @property sourceMint Solana mint that supplies the factor.
 * @property value Exact positive decimal factor: shares = atomic / 10^decimals × value.
 * @property pendingUpdate Scheduled factor and its activation time, or null. Never applied locally;
 *   the reading stops being usable at activation.
 * @property observedSlot Finalized Solana slot of the reading, a nonnegative safe integer.
 * @property observedAt Authority observation time.
 * @property evaluatedAt Verified Solana clock at observation.
 * @property validUntil Refresh deadline, at most 600 seconds after observedAt; not a transaction expiry.
 * @property generation Evidence-store recovery generation the reading was accepted under.
 * @example
 * const multiplier: XstockMultiplier = await getXstockMultiplier(client, { token: 'shield_arc22_nvdax.aleo' })
 */
export type XstockMultiplier = Readonly<{
  network: XstockBinding['network'];
  token: string;
  bindingId: string;
  decimals: number;
  sourceMint: string;
  value: string;
  pendingUpdate: Readonly<{ value: string; effectiveAt: number }> | null;
  observedSlot: number;
  observedAt: number;
  evaluatedAt: number;
  validUntil: number;
  generation: number;
}>;

/**
 * Identifies finalized source evidence independently of wallet accounts and asset aliases.
 * @property sourceNetwork Solana source network; protocol v1 supports mainnet-beta.
 * @property sourceMint Canonical Solana mint backing every alias.
 * @example
 * const source: XstockSource = { sourceNetwork: 'mainnet-beta', sourceMint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh' }
 */
export type XstockSource = Readonly<{
  sourceNetwork: XstockBinding['sourceNetwork'];
  sourceMint: string;
}>;
/**
 * Carries accepted ready or blocked source evidence; expiry never erases its ordering floor.
 * @property status Whether the authority permits use of this observation.
 * @property observation Finalized factor, source slot, and observation deadlines.
 * @example
 * const evidence: XstockEvidence = { status: 'ready', observation }
 */
export type XstockEvidence = Readonly<{
  status: 'ready' | 'blocked';
  observation: UiMultiplier;
}>;
/**
 * Persists the complete ordered evidence state in a shared atomic store.
 * @property generation Nonnegative safe-integer recovery generation; old in-flight writes cannot cross it.
 * @property revision Nonnegative safe-integer storage revision, monotonic within its generation.
 * @property evidence Accepted source evidence, or null before any acceptance.
 * @example
 * const state: XstockEvidenceState = { generation: 0, revision: 0, evidence: null }
 */
export type XstockEvidenceState = Readonly<{
  generation: number;
  revision: number;
  evidence: XstockEvidence | null;
}>;

/**
 * Stores durable evidence atomically by source network and mint, shared across accounts.
 * Adapters implement transactional persistence; the reader owns evidence ordering and version policy.
 * @example
 * const source = { sourceNetwork: 'mainnet-beta' as const, sourceMint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh' }
 * const state = await store.read(source)
 */
export interface XstockEvidenceStore {
  /**
   * Reads authoritative shared state without substituting a cached value.
   * @param source Source network and mint used as the storage key.
   * @returns Complete stored state, or emptyXstockEvidenceState() when absent.
   * @throws When persistence cannot be read or decoded.
   * @example
   * const state = await store.read(source)
   */
  read(source: XstockSource): XstockEvidenceState | Promise<XstockEvidenceState>;
  /**
   * Reads the latest state, invokes the synchronous reducer, and persists its result atomically.
   * Resolve only after commit; rejection must leave it unchanged.
   * A missing source is emptyXstockEvidenceState(). Do not await inside the reducer.
   * If a transaction retries, only the final reducer invocation may be committed.
   * @param source Source network and mint whose state is updated.
   * @param reducer Pure synchronous transition applied inside the transaction.
   * @returns Resolves after commit; rejection must leave persistence unchanged.
   * @throws When the transaction cannot commit or the reducer rejects its input.
   * @example
   * await store.update(source, current => current)
   */
  update(
    source: XstockSource,
    reducer: (current: XstockEvidenceState) => XstockEvidenceState
  ): void | Promise<void>;
}
/**
 * Identifies metadata failures that prevent displaying or preparing share amounts.
 * @example
 * const reason: XstockReadFailure = 'expired'
 */
export type XstockReadFailure =
  | 'invalid'
  | 'unsupported'
  | 'unavailable'
  | 'expired'
  | 'regressed'
  | 'persistence-required'
  | 'network-mismatch'
  | 'binding-changed'
  | 'reset'
  | 'registry-unavailable'
  | 'activation-pending'
  | 'execution-expired';
