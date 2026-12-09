import { xstockBindingSchema, xstockObservationSchema, type XstockBinding } from './protocol.js'
import type { z } from 'zod'

/**
 * Carries a finalized Solana multiplier observation in Wallet Services protocol v1.
 * Times use Unix seconds; the pending factor is informational and never activated locally.
 * @property sourceChain Finalized source chain, always SOLANA in protocol v1.
 * @property sourceMint Canonical backing mint matched to the registry binding.
 * @property current Exact positive decimal display factor active at evaluatedAt.
 * @property pendingUpdate Scheduled factor and Unix activation time, or null; never applied locally.
 * @property observedSlot Nonnegative safe-integer finalized slot used for durable ordering.
 * @property observedAt Server observation timestamp in Unix seconds; unchanged on cache hits.
 * @property evaluatedAt Verified finalized Solana Clock timestamp in Unix seconds.
 * @property validUntil Refresh deadline in Unix seconds; not a transaction expiry.
 */
export type UiMultiplier = Readonly<z.infer<typeof xstockObservationSchema>>

/**
 * Binds a multiplier to its authoritative Aleo token and Solana source identity.
 * @property binding Validated registry identity, including network and eight atomic decimals.
 * @property observation Finalized source evidence; never a factor inferred from a symbol.
 */
export type XstockAmountContext = { binding: XstockBinding; observation: UiMultiplier }

/** Validates unsigned decimal text and returns its integer coefficient and decimal scale. */
function decimal(value: string): { coefficient: bigint; scale: number } {
  if (typeof value !== 'string' || value.length > 1024 || !/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error('Expected an unsigned decimal string of at most 1024 characters')
  }
  const [whole, fraction = ''] = value.split('.')
  return { coefficient: BigInt(whole! + fraction), scale: fraction.length }
}

/** Renders an exact signed integer coefficient with a decimal scale. */
function render(value: bigint, scale: number): string {
  const negative = value < 0n
  const digits = (negative ? -value : value).toString().padStart(scale + 1, '0')
  const result = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '') : digits
  return `${negative ? '-' : ''}${result}`
}

/**
 * Validates multiplier identity and usability at the point of conversion.
 * @param context Registry binding and source observation to validate.
 * @param nowMs Current Unix milliseconds. Defaults to the device clock.
 * @returns A detached context with matching source and valid observation times.
 * @throws When metadata is malformed, mismatched, future-dated, expired, or at a pending activation.
 * @example
 * const current = validateXstockContext(context)
 */
export function validateXstockContext(context: XstockAmountContext, nowMs = Date.now()): XstockAmountContext {
  const binding = xstockBindingSchema.parse(context.binding)
  const observation = xstockObservationSchema.parse(context.observation)
  const now = nowMs / 1000
  if (!Number.isFinite(now) || binding.sourceMint !== observation.sourceMint ||
      observation.observedAt > now + 5 || observation.evaluatedAt > now + 5 ||
      now >= Math.min(observation.validUntil, observation.pendingUpdate?.effectiveAt ?? Infinity)) {
    throw new Error('xStock multiplier unavailable, expired, or mismatched')
  }
  return { binding, observation }
}

/**
 * Converts raw atomic units to exact displayed xStock shares without floating-point arithmetic.
 * Computes atomic / 10^decimals * current; applies the factor exactly once and performs no I/O.
 * @param atomic Signed atomic quantity, including balance or position deltas.
 * @param context Authoritative binding and finalized multiplier observation.
 * @param nowMs Current Unix milliseconds. Defaults to the device clock.
 * @returns Exact decimal shares without rounding or grouping separators.
 * @throws When the observation is unavailable, expired, invalid, or bound to another mint.
 * @example
 * const shares = formatXstockShares(100000000n, context)
 */
export function formatXstockShares(atomic: bigint, context: XstockAmountContext, nowMs = Date.now()): string {
  const { binding, observation } = validateXstockContext(context, nowMs)
  const factor = decimal(observation.current)
  return render(atomic * factor.coefficient, binding.decimals + factor.scale)
}

/**
 * Converts displayed xStock shares to atomic units, rounding down using integer division.
 * Retains the original share input for later revalidation; this pure helper does not authorize signing.
 * @param shares Positive decimal share quantity; at most 1024 characters.
 * @param context Authoritative binding and finalized multiplier observation.
 * @param nowMs Current Unix milliseconds. Defaults to the device clock.
 * @returns Positive u128 atomic debit; fractional atomic dust is discarded.
 * @throws When metadata or the amount is invalid, below one atomic unit, or exceeds u128.
 * @example
 * const atomic = parseXstockShares('1.5', context)
 */
export function parseXstockShares(shares: string, context: XstockAmountContext, nowMs = Date.now()): bigint {
  const { binding, observation } = validateXstockContext(context, nowMs)
  const input = decimal(shares)
  const factor = decimal(observation.current)
  const atomic = input.coefficient * 10n ** BigInt(binding.decimals + factor.scale) /
    (factor.coefficient * 10n ** BigInt(input.scale))
  if (atomic <= 0n || atomic >= 2n ** 128n) throw new Error('xStock share amount must fit a positive u128 atomic debit')
  return atomic
}
