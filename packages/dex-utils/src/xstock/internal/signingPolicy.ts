// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { XstockReadError } from '../errors.js';
import type { XstockEvidenceState } from '../types.js';
import type { UiMultiplier } from './protocol.js';
import {
  isFreshSigningMultiplier,
  snapshotUiMultiplier,
  uiMultiplierExpiresAt,
} from './observation.js';

/**
 * Captures the reviewed recovery generation and minimum finalized slot.
 * @property generation Nonnegative safe-integer recovery generation captured before the lookup.
 * @property floor Minimum acceptable finalized slot as a nonnegative safe integer.
 * @example
 * const context: SigningContext = { generation: 0, floor: 0 }
 */
export type SigningContext = { generation: number; floor: number };

/**
 * Checks source freshness against the final durable evidence read.
 * Computes the check without reading a network or writing storage; callers must recheck after further waits.
 * @param candidate Validated finalized observation returned for the requested binding.
 * @param current Authoritative shared state read after candidate persistence.
 * @param context Reviewed recovery generation and minimum finalized slot.
 * @param now Current Unix milliseconds as a finite number.
 * @returns Detached observation with the earliest accepted deadline, suitable for immediate share conversion.
 * @throws XstockReadError when evidence is reset, blocked, regressed, expired, over thirty seconds
 *   old, or unsafe across a pending update.
 * @example
 * const observation = checkSigningObservation(candidate, current, context, Date.now())
 */
export function checkSigningObservation(
  candidate: UiMultiplier,
  current: XstockEvidenceState,
  context: SigningContext,
  now: number
): UiMultiplier {
  if (current.generation !== context.generation) throw new XstockReadError('reset');
  if (!current.evidence) throw new XstockReadError('unavailable');
  if (
    candidate.observedSlot < context.floor ||
    current.evidence.observation.observedSlot > candidate.observedSlot
  )
    throw new XstockReadError('regressed');
  if (current.evidence.status === 'blocked') throw new XstockReadError('activation-pending');
  const observation = snapshotUiMultiplier({
    ...candidate,
    validUntil: Math.min(candidate.validUntil, current.evidence.observation.validUntil),
  });
  if (!isFreshSigningMultiplier(observation, now)) throw new XstockReadError('invalid');
  if (now >= uiMultiplierExpiresAt(observation)) throw new XstockReadError('expired');
  if (observation.pendingUpdate) throw new XstockReadError('activation-pending');
  return observation;
}
