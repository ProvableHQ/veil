// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { z } from 'zod';
import { xstockObservationSchema, xstockSlotSchema } from './protocol.js';
import { snapshotUiMultiplier, hasValidUiMultiplierTimes } from './observation.js';
import { XstockReadError } from './errors.js';
import type {
  XstockEvidence,
  XstockEvidenceState,
  XstockEvidenceStore,
  XstockSource,
} from './types.js';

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

/** Validate external candidate data at the persistence boundary, before any write. */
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

/** Validate persisted ordering independently of the current device clock. */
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

/** Pure ordering policy over validated immutable evidence. Expiry never lowers a floor. */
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

/** Compare canonical fields without depending on serialization or property order. */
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

type Transition =
  | { type: 'accept'; generation: number; evidence: XstockEvidence }
  | { type: 'reset'; expected: Pick<XstockEvidenceState, 'generation' | 'revision'> };
function increment(value: number) {
  if (!Number.isSafeInteger(value + 1)) throw new XstockReadError('invalid');
  return value + 1;
}
/** Core alone owns reset fencing, evidence selection, and storage versions. */
export function transitionXstockEvidence(
  previous: XstockEvidenceState,
  action: Transition
): XstockEvidenceState {
  if (action.type === 'reset') {
    if (compareXstockVersions(previous, action.expected) !== 0) return previous;
    return Object.freeze({
      generation: increment(previous.generation),
      revision: 0,
      evidence: null,
    });
  }
  if (previous.generation !== action.generation) return previous;
  const evidence = newestXstockEvidence(previous.evidence, action.evidence);
  if (equalXstockEvidence(evidence, previous.evidence)) return previous;
  return Object.freeze({ ...previous, revision: increment(previous.revision), evidence });
}
/** Orders storage generations first and revisions second without consulting the device clock. */
export function compareXstockVersions(
  a: Pick<XstockEvidenceState, 'generation' | 'revision'>,
  b: Pick<XstockEvidenceState, 'generation' | 'revision'>
) {
  return a.generation - b.generation || a.revision - b.revision;
}

/** Display/test reference: the adapter supplies atomicity and has no feature policy. */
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
