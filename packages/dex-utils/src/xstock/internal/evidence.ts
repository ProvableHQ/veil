// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { z } from 'zod';
import { xstockObservationSchema, xstockSlotSchema } from './protocol.js';
import { snapshotUiMultiplier, hasValidUiMultiplierTimes } from './observation.js';
import { XstockReadError } from '../errors.js';
import type {
  XstockEvidence,
  XstockEvidenceState,
  XstockEvidenceStore,
  XstockSource,
} from '../types.js';

/**
 * Keys multiplier evidence by source network and mint across signing accounts and aliases.
 * @param source Authoritative source identity, never an account or token symbol.
 * @returns Stable colon-separated source key without performing I/O.
 * @example
 * const key = xstockSourceKey({ sourceNetwork: 'mainnet-beta', sourceMint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh' })
 */
export const xstockSourceKey = (source: XstockSource) =>
  `${source.sourceNetwork}:${source.sourceMint}`;
const evidenceSchema = z
  .object({ status: z.enum(['ready', 'blocked']), observation: xstockObservationSchema })
  .strict();
const stateSchema = z
  .object({
    generation: xstockSlotSchema,
    revision: xstockSlotSchema,
    evidence: evidenceSchema.nullable(),
  })
  .strict();
/**
 * Creates initial evidence only for a source absent from durable storage.
 * @returns Frozen generation zero, revision zero, and null evidence; never use to replace existing state.
 * @example
 * const initial = emptyXstockEvidenceState()
 */
export const emptyXstockEvidenceState = (): XstockEvidenceState =>
  Object.freeze({ generation: 0, revision: 0, evidence: null });

function snapshotEvidence(evidence: XstockEvidence): XstockEvidence {
  return Object.freeze({
    status: evidence.status,
    observation: snapshotUiMultiplier(evidence.observation),
  });
}
function assertSource(source: XstockSource, evidence: XstockEvidence | null) {
  if (evidence && evidence.observation.sourceMint !== source.sourceMint)
    throw new XstockReadError('invalid');
}

/**
 * Validates candidate source evidence before persistence.
 * @param source Network and mint that the observation must match.
 * @param value Untrusted ready or blocked evidence received from the authority.
 * @param now Current Unix milliseconds as a finite number; permits at most five seconds of future skew.
 * @returns Detached, immutable evidence without reading storage or writing state.
 * @throws XstockReadError when the candidate is malformed, source-mismatched, or future-dated.
 * @example
 * const evidence = parseXstockEvidence(source, candidate, Date.now())
 */
export function parseXstockEvidence(
  source: XstockSource,
  value: unknown,
  now: number
): XstockEvidence {
  const result = evidenceSchema.safeParse(value);
  if (!result.success) throw new XstockReadError('invalid');
  assertSource(source, result.data);
  if (!hasValidUiMultiplierTimes(result.data.observation, now))
    throw new XstockReadError('invalid');
  return snapshotEvidence(result.data);
}

/**
 * Validates stored evidence independently of the current device clock.
 * @param source Network and mint to which stored evidence must belong.
 * @param value Complete generation, revision, and evidence loaded from shared storage.
 * @returns Detached state with nonnegative safe-integer versions; expired evidence retains its slot floor.
 * @throws XstockReadError when versions, evidence, or source identity are invalid.
 * @example
 * const state = parseXstockEvidenceState(source, await store.read(source))
 */
export function parseXstockEvidenceState(
  source: XstockSource,
  value: unknown
): XstockEvidenceState {
  const result = stateSchema.safeParse(value);
  if (!result.success) throw new XstockReadError('invalid');
  assertSource(source, result.data.evidence);
  return Object.freeze({
    ...result.data,
    evidence: result.data.evidence ? snapshotEvidence(result.data.evidence) : null,
  });
}

/**
 * Selects source evidence without lowering an accepted slot floor.
 * Computes the selection without contacting a network or persisting the result.
 * @param previous Accepted evidence, or null before the first observation.
 * @param candidate Validated candidate for the same source.
 * @returns Evidence with the newest slot; equal-slot blocks win and deadlines cannot extend.
 * @throws XstockReadError when equal slots disagree or finalized Clock regresses.
 * @example
 * const accepted = newestXstockEvidence(null, candidate)
 */
export function newestXstockEvidence(
  previous: XstockEvidence | null,
  candidate: XstockEvidence
): XstockEvidence {
  if (!previous) return candidate;
  const a = previous.observation,
    b = candidate.observation;
  if (a.sourceMint !== b.sourceMint) throw new XstockReadError('invalid');
  if (b.observedSlot < a.observedSlot) return previous;
  if (
    b.evaluatedAt < a.evaluatedAt ||
    (a.observedSlot === b.observedSlot &&
      (a.evaluatedAt !== b.evaluatedAt ||
        a.current !== b.current ||
        a.pendingUpdate?.value !== b.pendingUpdate?.value ||
        a.pendingUpdate?.effectiveAt !== b.pendingUpdate?.effectiveAt))
  )
    throw new XstockReadError('invalid');
  if (a.observedSlot === b.observedSlot)
    return snapshotEvidence({
      status: previous.status === 'blocked' || candidate.status === 'blocked' ? 'blocked' : 'ready',
      observation: { ...b, validUntil: Math.min(a.validUntil, b.validUntil) },
    });
  return candidate;
}

/**
 * Compares every canonical field of two accepted observations.
 * Performs no network or storage operations.
 * @param a First evidence value, or null when absent.
 * @param b Second evidence value, or null when absent.
 * @returns Whether status, source, factor, pending update, slot, and timestamps agree.
 * @example
 * const unchanged = equalXstockEvidence(previous, candidate)
 */
export function equalXstockEvidence(a: XstockEvidence | null, b: XstockEvidence | null): boolean {
  if (!a || !b) return a === b;
  const x = a.observation,
    y = b.observation;
  return (
    a.status === b.status &&
    x.sourceChain === y.sourceChain &&
    x.sourceMint === y.sourceMint &&
    x.current === y.current &&
    x.observedSlot === y.observedSlot &&
    x.observedAt === y.observedAt &&
    x.evaluatedAt === y.evaluatedAt &&
    x.validUntil === y.validUntil &&
    x.pendingUpdate?.value === y.pendingUpdate?.value &&
    x.pendingUpdate?.effectiveAt === y.pendingUpdate?.effectiveAt
  );
}

/**
 * Defines an evidence candidate and its captured recovery generation.
 * @property generation Nonnegative safe-integer generation read before requesting the candidate.
 * @property evidence Validated ready or blocked observation for the same source.
 */
type EvidenceAcceptance = { generation: number; evidence: XstockEvidence };

/**
 * Advances stored evidence without crossing a recovery generation or lowering a slot floor.
 * Computes the transition only; the storage adapter must commit it atomically.
 * @param previous Authoritative state supplied by the storage transaction.
 * @param candidate Validated evidence and the generation captured before its lookup.
 * @returns Next immutable state; stale-generation candidates leave state unchanged.
 * @throws XstockReadError when evidence conflicts or revision would exceed Number.MAX_SAFE_INTEGER.
 * @example
 * const next = acceptXstockEvidence(previous, { generation: previous.generation, evidence: candidate })
 */
export function acceptXstockEvidence(previous: XstockEvidenceState, candidate: EvidenceAcceptance): XstockEvidenceState {
  if (previous.generation !== candidate.generation) return previous;
  const evidence = newestXstockEvidence(previous.evidence, candidate.evidence);
  if (equalXstockEvidence(evidence, previous.evidence)) return previous;
  const revision = previous.revision + 1;
  if (!Number.isSafeInteger(revision)) throw new XstockReadError('invalid');
  return Object.freeze({ ...previous, revision, evidence });
}
/**
 * Orders storage generations first and revisions second.
 * Reads neither a device clock nor persistent storage.
 * @param a First nonnegative safe-integer generation and revision.
 * @param b Second nonnegative safe-integer generation and revision.
 * @returns A negative number for an older version, zero for equal versions, or a positive number for
 *   a newer version.
 * @example
 * const order = compareXstockVersions({ generation: 0, revision: 1 }, { generation: 0, revision: 2 })
 */
export function compareXstockVersions(
  a: Pick<XstockEvidenceState, 'generation' | 'revision'>,
  b: Pick<XstockEvidenceState, 'generation' | 'revision'>
) {
  return a.generation - b.generation || a.revision - b.revision;
}

/**
 * Creates an in-memory evidence store for display and deterministic examples.
 * Allocates process memory only. Do not use as durable persistence for signing preparation.
 * @returns A synchronous transactional store that loses evidence when the process ends.
 * @example
 * const store = createInMemoryXstockEvidenceStore()
 */
export function createInMemoryXstockEvidenceStore(): XstockEvidenceStore {
  const states = new Map<string, XstockEvidenceState>();
  const read = (source: XstockSource) =>
    states.get(xstockSourceKey(source)) ?? emptyXstockEvidenceState();
  return {
    read,
    update(source, reducer) {
      states.set(xstockSourceKey(source), reducer(read(source)));
    },
  };
}
