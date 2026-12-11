import { readDisplayMultiplier, readSigningMultiplier, type XstockContext } from '../internal/context.js'
import type { XstockMultiplier } from '../types.js'
import { resolveXstock, xstockTokenKey, type XstockActionClient } from './internal.js'

/**
 * Selects the token whose multiplier is read and how fresh the reading must be.
 * @property token Aleo token program, such as `shield_arc22_nvdax.aleo`; a `/index` suffix
 *   selects a token index and defaults to `/0`. Never a display symbol.
 * @property forSigning Requires a signing-grade reading: evidence at most thirty seconds old, no
 *   pending issuer update, and a durable evidence store. Defaults to false, which suits
 *   displaying balances. Set it when the reading will size a transaction.
 * @property xstock Authority wiring. Defaults to the client's, attached by xstockActions.
 * @example
 * const params: GetXstockMultiplierParameters = { token: 'shield_arc22_nvdax.aleo' }
 */
export type GetXstockMultiplierParameters = {
  token: string
  forSigning?: boolean
  xstock?: XstockContext
}

/**
 * Reads the authoritative xStock multiplier for a token on the client's network.
 * Contacts the configured Wallet Services authority and commits the evidence to the store so
 * later readings cannot regress. Does not sign, prove, or submit a transaction.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`.
 * @param params Token and required freshness.
 * @returns A plain-data reading for the share helpers, quotes, and checkXstockMultiplier.
 * @throws XstockReadError when the token has no binding (`unsupported`), evidence is missing,
 *   expired, pending an issuer update, or regressed, or a signing-grade reading lacks a durable
 *   store (`persistence-required`). A missing multiplier is never reported as factor one.
 * @example
 * const multiplier = await getXstockMultiplier(client, { token: 'shield_arc22_nvdax.aleo' })
 * const shares = formatXstockShares(rawBalance, multiplier)
 */
export async function getXstockMultiplier(client: XstockActionClient, params: GetXstockMultiplierParameters): Promise<XstockMultiplier> {
  const { context, network } = resolveXstock(client, params.xstock)
  const tokenKey = xstockTokenKey(params.token)
  return params.forSigning
    ? readSigningMultiplier(context, network, tokenKey)
    : readDisplayMultiplier(context, network, tokenKey)
}
