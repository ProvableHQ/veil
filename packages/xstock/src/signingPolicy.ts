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

export type SigningContext = {
  generation: number;
  floor: number;
  transactionExpiresAt?: number;
  wallStart: number;
  monoStart: number;
};

/** Pure final authorization policy, evaluated after the last shared-store read. */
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
