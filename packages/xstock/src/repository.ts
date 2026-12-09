// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { hasValidUiMultiplierTimes } from './observation.js';
import { XstockReadError, asXstockReadError } from './errors.js';
import {
  newestXstockEvidence,
  equalXstockEvidence,
  parseXstockEvidence,
  parseXstockEvidenceState,
  xstockSourceKey,
  transitionXstockEvidence,
  compareXstockVersions,
} from './evidence.js';
import type {
  XstockEvidence,
  XstockEvidenceState,
  XstockEvidenceStore,
  XstockSource,
} from './types.js';

/**
 * Orders source evidence and publishes only committed storage versions.
 * Uses shared transactional persistence to reject rollback and prevent delayed writes from crossing
 *   recovery generations.
 * @example
 * const repository = new XstockEvidenceRepository(store, Date.now)
 */
export class XstockEvidenceRepository {
  private readonly states = new Map<string, XstockEvidenceState>();
  private readonly listeners = new Set<() => void>();
  private notificationPending = false;
  /**
   * Configures shared evidence persistence without reading or writing it.
   * @param store Transactional source store shared across aliases and signing accounts.
   * @param now Clock returning current Unix milliseconds for candidate validation.
   * @example
   * const repository = new XstockEvidenceRepository(store, Date.now)
   */
  constructor(
    private readonly store: XstockEvidenceStore,
    private readonly now: () => number
  ) {}

  /**
   * Reads authoritative persistence and checks accepted version progress.
   * @param source Source network and mint whose durable ordering floor is required.
   * @returns Validated immutable state, retaining a newer version learned while a read was in flight.
   * @throws XstockReadError when persistence is unreadable, malformed, or rolled back.
   * @example
   * const state = await repository.read(source)
   */
  async read(source: XstockSource): Promise<XstockEvidenceState> {
    const known = this.current(source);
    try {
      const state = parseXstockEvidenceState(
        source,
        await this.store.read({
          sourceNetwork: source.sourceNetwork,
          sourceMint: source.sourceMint,
        })
      );
      // Only progress learned after this read began can supersede a delayed result.
      this.assertProgress(known, state);
      return this.publish(source, state);
    } catch (error) {
      throw asXstockReadError(error);
    }
  }
  /**
   * Commits validated source evidence through an atomic storage transaction.
   * @param source Network and mint that the candidate must match.
   * @param candidate Ready or blocked observation whose slot and timestamps are validated before commit.
   * @param generation Nonnegative safe-integer generation captured before the request.
   * @returns Committed state, or a newer accepted state that superseded its completion.
   * @throws XstockReadError when persistence fails, evidence conflicts, or the recovery generation changes.
   * @example
   * const state = await repository.accept(source, candidate, previous.generation)
   */
  async accept(
    source: XstockSource,
    candidate: XstockEvidence,
    generation: number
  ): Promise<XstockEvidenceState> {
    const evidence = parseXstockEvidence(source, candidate, this.now());
    const committed = await this.update(source, (current) => {
      if (!hasValidUiMultiplierTimes(evidence.observation, this.now()))
        throw new XstockReadError('invalid');
      return transitionXstockEvidence(current, { type: 'accept', generation, evidence });
    });
    const reset = committed.generation !== generation;
    const state = this.publish(source, committed);
    // A newer cache must never conceal a transaction's rejected generation fence.
    if (reset || state.generation !== generation) throw new XstockReadError('reset');
    return state;
  }
  /**
   * Performs an explicit recovery only at the expected durable version.
   * @param source Source network and mint selected by operator support tooling.
   * @param expected Exact generation and revision approved for recovery; callers must invalidate
   *   outstanding reviews.
   * @returns Whether the transaction advanced the generation and cleared evidence; stale attempts
   *   leave state unchanged.
   * @throws XstockReadError when storage fails or persisted versions regress.
   * @example
   * const recovered = await repository.reset(source, expected)
   */
  async reset(source: XstockSource, expected: XstockEvidenceState): Promise<boolean> {
    const version = { generation: expected.generation, revision: expected.revision };
    let changed = false;
    const committed = await this.update(source, (current) => {
      const next = transitionXstockEvidence(current, { type: 'reset', expected: version });
      changed = next !== current;
      return next;
    });
    this.publish(source, committed);
    return changed;
  }
  /**
   * Reads the latest committed state known to this instance.
   * @param source Source network and mint used to select the in-memory entry.
   * @returns Known state, or undefined; does not replace an authoritative persistence read for signing.
   * @example
   * const known = repository.current(source)
   */
  current(source: XstockSource) {
    return this.states.get(xstockSourceKey(source));
  }
  /**
   * Subscribes to committed evidence changes coalesced within one microtask.
   * @param listener Callback invoked after committed state publication; observer failures cannot
   *   alter acceptance.
   * @returns A disposer for this subscription.
   * @example
   * const unsubscribe = repository.subscribe(() => console.log(repository.current(source)))
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async update(
    source: XstockSource,
    transition: (current: XstockEvidenceState) => XstockEvidenceState
  ) {
    let committed: XstockEvidenceState | undefined;
    try {
      await this.store.update(
        { sourceNetwork: source.sourceNetwork, sourceMint: source.sourceMint },
        (raw) => {
          const current = parseXstockEvidenceState(source, raw);
          // The reducer receives authoritative state, not a delayed completion.
          this.assertProgress(this.current(source), current);
          committed = transition(current);
          return committed;
        }
      );
      if (!committed) throw new XstockReadError('invalid');
      return committed;
    } catch (error) {
      throw asXstockReadError(error);
    }
  }
  private publish(source: XstockSource, state: XstockEvidenceState): XstockEvidenceState {
    const key = xstockSourceKey(source),
      previous = this.states.get(key);
    if (previous) {
      const order = compareXstockVersions(state, previous);
      if (order < 0) return previous;
      this.assertProgress(previous, state);
      if (order === 0) return previous;
    }
    this.states.set(key, state);
    if ((!previous && !state.evidence) || this.notificationPending) return state;
    this.notificationPending = true;
    queueMicrotask(() => {
      this.notificationPending = false;
      for (const listener of this.listeners) {
        try {
          listener();
        } catch {
          /* Observer failures cannot alter acceptance. */
        }
      }
    });
    return state;
  }

  private assertProgress(previous: XstockEvidenceState | undefined, state: XstockEvidenceState) {
    if (!previous) return;
    const order = compareXstockVersions(state, previous);
    if (order < 0) throw new XstockReadError('invalid');
    if (order === 0) {
      if (!equalXstockEvidence(state.evidence, previous.evidence))
        throw new XstockReadError('invalid');
      return;
    }
    if (state.generation !== previous.generation || !previous.evidence) return;
    if (
      !state.evidence ||
      !equalXstockEvidence(newestXstockEvidence(previous.evidence, state.evidence), state.evidence)
    )
      throw new XstockReadError('invalid');
  }
}
