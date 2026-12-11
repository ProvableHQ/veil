// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import type { XstockReadFailure } from './types.js';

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
