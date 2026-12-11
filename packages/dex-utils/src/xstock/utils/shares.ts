import { XstockReadError } from '../errors.js'
import { parseMultiplier } from '../internal/multiplier.js'
import type { XstockFactor, XstockMultiplier } from '../types.js'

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

/** Distinguishes an authority reading, which carries deadlines, from a caller-sourced factor. */
function isReading(multiplier: XstockMultiplier | XstockFactor): multiplier is XstockMultiplier {
  return 'validUntil' in multiplier || 'token' in multiplier
}

/** Resolves either multiplier form to a positive factor and the token's decimal exponent. */
function resolve(multiplier: XstockMultiplier | XstockFactor, nowMs: number): { factor: { coefficient: bigint; scale: number }; decimals: number } {
  if (!multiplier || typeof multiplier !== 'object') throw new Error('Expected an xStock multiplier; a missing multiplier is never factor one')
  if (isReading(multiplier)) {
    const reading = assertXstockMultiplierUsable(multiplier, nowMs)
    return { factor: decimal(reading.value), decimals: reading.decimals }
  }
  const factor = decimal(multiplier.value)
  if (factor.coefficient <= 0n) throw new Error('xStock multiplier must be a positive decimal')
  if (!Number.isInteger(multiplier.decimals) || multiplier.decimals < 0 || multiplier.decimals > 255) {
    throw new Error('xStock multiplier decimals must be an integer from 0 through 255')
  }
  return { factor, decimals: multiplier.decimals }
}

/**
 * Validates an authority reading and its usability at a point in time.
 * Computes a detached result without contacting a network or reading storage.
 * @param multiplier Reading from getXstockMultiplier, possibly deserialized.
 * @param nowMs Finite Unix milliseconds supplied as a number. Defaults to Date.now(); pass a clock
 *   value for deterministic checks.
 * @returns A validated, frozen copy of the reading.
 * @throws XstockReadError `invalid` when the reading is malformed or future-dated, and `expired`
 *   at its refresh deadline or pending activation.
 * @example
 * const usable = assertXstockMultiplierUsable(multiplier)
 */
export function assertXstockMultiplierUsable(multiplier: XstockMultiplier, nowMs = Date.now()): XstockMultiplier {
  const reading = parseMultiplier(multiplier)
  const now = nowMs / 1000
  if (!Number.isFinite(now) || reading.observedAt > now + 5 || reading.evaluatedAt > now + 5) throw new XstockReadError('invalid')
  if (now >= Math.min(reading.validUntil, reading.pendingUpdate?.effectiveAt ?? Infinity)) throw new XstockReadError('expired')
  return reading
}

/**
 * Converts raw atomic units to exact displayed xStock shares without floating-point arithmetic.
 * Computes atomic / 10^decimals × multiplier; does not contact a network or request a signature.
 * @param atomic Signed bigint atomic quantity, including balance or position deltas; no u128 bound
 *   is imposed on display.
 * @param multiplier Reading from getXstockMultiplier, or a caller-sourced `{ value, decimals }`
 *   factor. A reading is checked against its deadlines; a bare factor is used as given.
 * @param nowMs Finite Unix milliseconds supplied as a number. Defaults to Date.now(); only
 *   consulted for a reading.
 * @returns Exact decimal shares without rounding or grouping separators.
 * @throws When the multiplier is missing, malformed, or an expired reading.
 * @example
 * const shares = formatXstockShares(100000000n, { value: '1.25', decimals: 8 }) // '1.25'
 */
export function formatXstockShares(atomic: bigint, multiplier: XstockMultiplier | XstockFactor, nowMs = Date.now()): string {
  if (typeof atomic !== 'bigint') throw new Error('Expected a bigint atomic amount')
  const { factor, decimals } = resolve(multiplier, nowMs)
  return render(atomic * factor.coefficient, decimals + factor.scale)
}

/**
 * Converts displayed xStock shares to atomic units, rounding down using integer division.
 * Computes a bigint debit without contacting a network or requesting a signature.
 * @param shares Positive decimal share quantity; at most 1024 characters.
 * @param multiplier Reading from getXstockMultiplier, or a caller-sourced `{ value, decimals }`
 *   factor. A reading is checked against its deadlines; a bare factor is used as given.
 * @param nowMs Finite Unix milliseconds supplied as a number. Defaults to Date.now(); only
 *   consulted for a reading.
 * @returns Positive u128 atomic debit; fractional atomic dust is discarded.
 * @throws When the multiplier or amount is invalid, below one atomic unit, or exceeds u128.
 * @example
 * const atomic = parseXstockShares('1', { value: '1.25', decimals: 8 }) // 80000000n
 */
export function parseXstockShares(shares: string, multiplier: XstockMultiplier | XstockFactor, nowMs = Date.now()): bigint {
  const { factor, decimals } = resolve(multiplier, nowMs)
  const input = decimal(shares)
  const atomic = input.coefficient * 10n ** BigInt(decimals + factor.scale) /
    (factor.coefficient * 10n ** BigInt(input.scale))
  if (atomic <= 0n || atomic >= 2n ** 128n) throw new Error('xStock share amount must fit a positive u128 atomic debit')
  return atomic
}

/**
 * Reports whether a raw amount is exactly what a share input rounds to under its multiplier.
 * Checks arithmetic only: a reading's validity window is ignored, because freshness is
 * confirmed against the authority by assertXstockMultiplierIsCurrent. Computes without contacting a network.
 * @param params The share input, its multiplier, and the atomic amount as a bigint (u128).
 * @returns True when the shares round down to exactly `amount`.
 * @throws When the shares or multiplier are malformed.
 * @example
 * verifyXstockShares({ shares: '1', multiplier: { value: '1.25', decimals: 8 }, amount: 80000000n }) // true
 */
export function verifyXstockShares(params: { shares: string; multiplier: XstockMultiplier | XstockFactor; amount: bigint }): boolean {
  const { shares, multiplier } = params
  if (!multiplier || typeof multiplier !== 'object') throw new Error('Expected an xStock multiplier; a missing multiplier is never factor one')
  // Reduce to the bare factor so an expired reading can still be verified for integrity.
  return parseXstockShares(shares, { value: multiplier.value, decimals: multiplier.decimals }) === params.amount
}
