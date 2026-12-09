// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import type { UiMultiplier } from './amounts.js';
import type { XstockBinding } from './protocol.js';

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
   * Atomically reads the latest state, invokes the synchronous reducer, and persists
   * its return value. Resolve only after commit; rejection must leave it unchanged.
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
/** Identifies metadata failures that prevent displaying or preparing share amounts. * @example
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
