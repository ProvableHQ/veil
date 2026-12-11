// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import type { XstockMultiplier, XstockReadFailure } from './types.js';

/**
 * Reports why authoritative multiplier evidence cannot be used.
 * Retains the underlying transport or storage failure as Error.cause without contacting a network.
 * @property reason Stable metadata failure category for caller error handling.
 * @example
 * const error = new XstockReadError('expired')
 */
export class XstockReadError extends Error {
  /**
   * Creates a metadata error without changing accepted evidence.
   * @param reason Failure category that prevents share display or preparation.
   * @param cause Optional underlying failure; omitted by default when no lower-level error exists.
   * @example
   * const error = new XstockReadError('unavailable', new Error('Storage read failed'))
   */
  constructor(
    readonly reason: XstockReadFailure,
    cause?: unknown
  ) {
    super(`xStock metadata ${reason}`, cause === undefined ? undefined : { cause });
    this.name = 'XstockReadError';
  }
}

/**
 * Reports that a multiplier relied on for a share amount no longer holds.
 * Thrown before signing or broadcast by actions that revalidate share amounts. Nothing was
 * submitted: recompute the amount from `latest`, obtain review, and start again.
 * @property previous Factor the reviewed amount was derived from.
 * @property latest Fresh signing-grade reading to rebuild the amount from.
 * @example
 * try { await swap(client, { quote }) } catch (error) {
 *   if (error instanceof XstockMultiplierChangedError) console.log(error.latest.value)
 * }
 */
export class XstockMultiplierChangedError extends Error {
  /**
   * Creates the error without contacting a network or changing accepted evidence.
   * @param previous Factor the reviewed amount was derived from.
   * @param latest Fresh reading that replaced it.
   * @example
   * const error = new XstockMultiplierChangedError('1.25', latest)
   */
  constructor(
    readonly previous: string,
    readonly latest: XstockMultiplier
  ) {
    super(`xStock multiplier changed from ${previous} to ${latest.value}; rebuild the share amount and review it again`);
    this.name = 'XstockMultiplierChangedError';
  }
}

/**
 * Normalizes metadata failures while retaining the original cause.
 * @param error Failure caught at a metadata or persistence boundary.
 * @param fallback Reason assigned to an unrecognized error. Defaults to unavailable; select a more
 *   specific operation failure when appropriate.
 * @returns The existing metadata error or a new error with the supplied failure as its cause.
 * @example
 * const failure = asXstockReadError(new Error('Storage read failed'))
 */
export function asXstockReadError(error: unknown, fallback: XstockReadFailure = 'unavailable') {
  return error instanceof XstockReadError ? error : new XstockReadError(fallback, error);
}
