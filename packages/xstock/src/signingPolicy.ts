// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import { XstockReadError } from './errors.js';
import type { XstockEvidenceState } from './types.js';
import type { UiMultiplier } from './amounts.js';
import { XSTOCK_MAX_CLOCK_FUTURE_MS } from './protocol.js';
import {
  isFreshSigningMultiplier,
  snapshotUiMultiplier,
  uiMultiplierExpiresAt,
} from './observation.js';

/**
 * Carries the reviewed version, slot floor, and local expiry clocks for authorization checks.
 * @property generation Nonnegative safe-integer recovery generation captured before the lookup.
 * @property floor Minimum acceptable finalized slot as a nonnegative safe integer.
 * @property transactionExpiresAt Optional execution-enforced Unix expiry in seconds; omitted by
 *   default, which rejects pending updates.
 * @property wallStart Unix milliseconds captured before work that can delay authorization.
 * @property monoStart Monotonic milliseconds captured alongside wallStart for expiry checks.
 * @example
 * const context: SigningContext = { generation: 0, floor: 0, wallStart: Date.now(), monoStart: performance.now() }
 */
export type SigningContext = {
  generation: number;
  floor: number;
  transactionExpiresAt?: number;
  wallStart: number;
  monoStart: number;
};

/**
 * Checks source freshness against the final durable evidence read.
 * Computes the check without reading a network or writing storage; callers must recheck after further waits.
 * @param candidate Validated finalized observation returned for the requested binding.
 * @param current Authoritative shared state read after candidate persistence.
 * @param context Reviewed generation, minimum slot, and optional execution-enforced expiry clocks.
 * @param now Current Unix milliseconds as a finite number.
 * @param monotonicNow Current monotonic milliseconds used to detect elapsed execution expiry.
 * @returns Detached observation with the earliest accepted deadline, suitable for immediate share conversion.
 * @throws XstockReadError when evidence is reset, blocked, regressed, expired, over thirty seconds
 *   old, or unsafe across a pending update.
 * @example
 * const observation = checkSigningObservation(candidate, current, context, Date.now(), performance.now())
 */
export function checkSigningObservation(
  candidate: UiMultiplier,
  current: XstockEvidenceState,
  context: SigningContext,
  now: number,
  monotonicNow: number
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
  const expiry = context.transactionExpiresAt;
  if (
    expiry !== undefined &&
    (now >= expiry * 1000 ||
      monotonicNow >= context.monoStart + expiry * 1000 - context.wallStart ||
      observation.evaluatedAt >= expiry)
  )
    throw new XstockReadError('execution-expired');
  if (
    observation.pendingUpdate &&
    (expiry === undefined ||
      expiry >= observation.pendingUpdate.effectiveAt - XSTOCK_MAX_CLOCK_FUTURE_MS / 1000)
  )
    throw new XstockReadError('activation-pending');
  return observation;
}
