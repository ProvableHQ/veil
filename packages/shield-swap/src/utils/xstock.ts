import type { XstockFactor, XstockMultiplier } from '@provablehq/dex-utils/xstock'
import type { TokenInfo } from './tokens.js'

/**
 * Derives the canonical token-index-zero identity used by xStock wrapper transitions.
 * Reads token metadata only; does not infer xStock classification or contact a network.
 * @param token DEX metadata containing the program that holds the underlying token records.
 * @returns Canonical Aleo program/token-index identifier for authoritative binding lookup.
 * @throws When the DEX metadata omits the underlying program.
 * @example
 * const tokenKey = getXstockTokenKey(token)
 */
export function getXstockTokenKey(token: TokenInfo): string {
  if (!token.underlyingProgram) throw new Error('Share conversion requires a canonical underlying token program')
  return `${token.underlyingProgram}/0`
}

/**
 * Rejects a multiplier that does not belong to a DEX token on the quoted network.
 * A reading must name the token's underlying program and network; either form must agree with
 * the token's decimals. Computes without contacting a network.
 * @internal
 */
export function assertTokenMultiplier(token: TokenInfo, network: string, multiplier: XstockMultiplier | XstockFactor): void {
  if (!multiplier || typeof multiplier !== 'object') throw new Error('Expected an xStock multiplier; a missing multiplier is never factor one')
  if ('token' in multiplier && (multiplier.token !== getXstockTokenKey(token) || multiplier.network !== network)) {
    throw new Error('xStock multiplier belongs to a different token or network')
  }
  if (multiplier.decimals !== token.decimals) throw new Error('Token decimals conflict with the xStock multiplier')
}
