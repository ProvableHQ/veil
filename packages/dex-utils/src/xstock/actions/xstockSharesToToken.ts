import type { XstockContext } from '../internal/context.js'
import type { XstockFactor, XstockMultiplier, XstockShares } from '../types.js'
import { parseXstockShares } from '../utils/shares.js'
import { getXstockMultiplier } from './getXstockMultiplier.js'
import { resolveXstock, type XstockActionClient } from './internal.js'

/**
 * Names the share quantity to convert to a raw token amount.
 * @property token Aleo token program, such as `shield_arc22_nvdax.aleo`, optionally with a
 *   `/index` suffix. Used to read the multiplier; ignored when one is supplied.
 * @property shares Positive decimal share quantity of at most 1024 characters.
 * @property multiplier Reading or `{ value, decimals }` factor to size the amount with. Defaults
 *   to a fresh signing-grade reading from the authority. Supply one when the caller sourced or
 *   already reviewed the factor; no authority request is made.
 * @property xstock Authority wiring. Defaults to the client's, attached by xstockActions.
 * @example
 * const params: XstockSharesToTokenParameters = { token: 'shield_arc22_nvdax.aleo', shares: '1' }
 */
export type XstockSharesToTokenParameters = {
  token: string
  shares: string
  multiplier?: XstockMultiplier | XstockFactor | undefined
  xstock?: XstockContext | undefined
}

/**
 * Carries a share-sized raw amount with the share input that produced it.
 * @property amount Positive u128 atomic debit as a bigint, rounded down.
 * @example
 * const { amount, shares, multiplier }: XstockSharesToTokenReturnType = await xstockSharesToToken(client, { token, shares: '1' })
 */
export type XstockSharesToTokenReturnType = XstockShares & { amount: bigint }

/**
 * Converts displayed xStock shares to the raw token amount to spend.
 * Applies the multiplier exactly once. Keep the returned `shares` and `multiplier` with the
 * amount as plain data and pass all three to assertXstockMultiplierIsCurrent or
 * recheckXstockSharesOnBroadcast before signing. Reads the authority and commits evidence
 * unless a multiplier is supplied; requires a durable store for that read. Does not sign,
 * prove, or submit.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`. Unused when a multiplier is supplied.
 * @param params Token, share quantity, and optional multiplier.
 * @returns The atomic amount with the share input that sized it.
 * @throws XstockReadError when the multiplier is unavailable, expired, pending an issuer update,
 *   or lacks a durable store; a missing multiplier is never factor one. Throws when the shares
 *   are invalid, below one atomic unit, or exceed u128.
 * @example
 * const { amount, shares, multiplier } = await xstockSharesToToken(client, { token: 'shield_arc22_nvdax.aleo', shares: '1' })
 */
export async function xstockSharesToToken(client: XstockActionClient, params: XstockSharesToTokenParameters): Promise<XstockSharesToTokenReturnType> {
  // Snapshot caller-owned input before awaiting so later mutation cannot alter the amount.
  const { token, shares, xstock } = params
  if (params.multiplier) {
    const multiplier = { ...params.multiplier }
    return { amount: parseXstockShares(shares, multiplier), shares, multiplier }
  }
  const multiplier = await getXstockMultiplier(client, { token, forSigning: true, xstock })
  // The read accepted this reading on the authority wiring's clock; size the amount on the same
  // clock so a configured `now` cannot make a reading it just accepted look expired or future-dated.
  return { amount: parseXstockShares(shares, multiplier, resolveXstock(client, xstock).context.now()), shares, multiplier }
}
