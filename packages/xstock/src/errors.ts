// Adapted from shield-core 9fac1281216561ad68a77376abdb2192903130e6.
import type { XstockReadFailure } from './types.js';

/** Reports why authoritative multiplier evidence cannot be used, preserving the underlying cause. */
export class XstockReadError extends Error {
  constructor(
    readonly reason: XstockReadFailure,
    cause?: unknown
  ) {
    super(`xStock metadata ${reason}`, cause === undefined ? undefined : { cause });
    this.name = 'XstockReadError';
  }
}

/** Service boundaries expose one metadata error contract, preserving the original cause. */
export function asXstockReadError(error: unknown, fallback: XstockReadFailure = 'unavailable') {
  return error instanceof XstockReadError ? error : new XstockReadError(fallback, error);
}
