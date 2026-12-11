import type { UiMultiplier } from './protocol.js'

/**
 * Detaches finalized source evidence from mutable transport objects.
 * Computes the result without contacting a network or reading storage.
 * @param value Previously validated source observation.
 * @returns An immutable observation with an independently frozen pending update.
 * @example
 * const copy = snapshotUiMultiplier(observation)
 */
export function snapshotUiMultiplier(value: UiMultiplier): UiMultiplier {
  return Object.freeze({ ...value, pendingUpdate: value.pendingUpdate ? Object.freeze({ ...value.pendingUpdate }) : null })
}

/**
 * Checks observation times against the device clock.
 * Computes the result without contacting a network or reading storage.
 * @param value Previously validated finalized source observation.
 * @param nowMs Current Unix milliseconds as a finite number.
 * @returns Whether both observation timestamps stay within the five-second future allowance.
 * @example
 * const usableTimes = hasValidUiMultiplierTimes(observation, Date.now())
 */
export function hasValidUiMultiplierTimes(value: UiMultiplier, nowMs: number): boolean {
  return Number.isFinite(nowMs) && value.observedAt <= nowMs / 1000 + 5 && value.evaluatedAt <= nowMs / 1000 + 5
}

/**
 * Requires evidence no more than thirty seconds old for share preparation.
 * Computes the result without contacting a network or reading storage.
 * @param value Previously validated finalized source observation.
 * @param nowMs Current Unix milliseconds as a finite number.
 * @returns Whether timestamps pass the future-skew and thirty-second signing-age checks.
 * @example
 * const fresh = isFreshSigningMultiplier(observation, Date.now())
 */
export function isFreshSigningMultiplier(value: UiMultiplier, nowMs: number): boolean {
  return hasValidUiMultiplierTimes(value, nowMs) && value.observedAt >= nowMs / 1000 - 30
}

/**
 * Stops multiplier use at the refresh deadline or pending activation.
 * Computes the result without contacting a network or reading storage.
 * @param value Previously validated finalized source observation.
 * @returns Earliest deadline in Unix milliseconds; never activates the pending factor.
 * @example
 * const deadlineMs = uiMultiplierExpiresAt(observation)
 */
export function uiMultiplierExpiresAt(value: UiMultiplier): number {
  return Math.min(value.validUntil, value.pendingUpdate?.effectiveAt ?? Infinity) * 1000
}
