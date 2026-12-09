import type { UiMultiplier } from './amounts.js'

/** Detaches finalized source evidence from mutable transport objects. */
export function snapshotUiMultiplier(value: UiMultiplier): UiMultiplier {
  return Object.freeze({ ...value, pendingUpdate: value.pendingUpdate ? Object.freeze({ ...value.pendingUpdate }) : null })
}

/** Checks observation timestamps against the device clock with protocol v1 future skew. */
export function hasValidUiMultiplierTimes(value: UiMultiplier, nowMs: number): boolean {
  return Number.isFinite(nowMs) && value.observedAt <= nowMs / 1000 + 5 && value.evaluatedAt <= nowMs / 1000 + 5
}

/** Requires a finalized observation at most thirty seconds old for share preparation. */
export function isFreshSigningMultiplier(value: UiMultiplier, nowMs: number): boolean {
  return hasValidUiMultiplierTimes(value, nowMs) && value.observedAt >= nowMs / 1000 - 30
}

/** Stops use at refresh expiry or pending activation without extrapolating Solana time. */
export function uiMultiplierExpiresAt(value: UiMultiplier): number {
  return Math.min(value.validUntil, value.pendingUpdate?.effectiveAt ?? Infinity) * 1000
}
