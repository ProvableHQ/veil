import type { XstockContext } from '../internal/context.js'
import { XstockMultiplierChangedError } from '../errors.js'
import type { XstockMultiplier, XstockShares } from '../types.js'
import { verifyXstockShares } from '../utils/shares.js'
import { checkXstockMultiplier } from './checkXstockMultiplier.js'
import type { XstockActionClient } from './internal.js'

/**
 * Names a share-sized amount whose multiplier is asserted before authorizing its transaction.
 * @property shares Original share input, as returned by xstockSharesToToken.
 * @property multiplier Reading or factor that sized the amount.
 * @property amount Atomic debit as a bigint (u128) that the transaction will spend.
 * @property token Aleo token program for a caller-sourced factor; ignored for a reading, which
 *   names its own token. Required with a bare factor.
 * @property xstock Authority wiring. Defaults to the client's, attached by xstockActions.
 * @example
 * const params: AssertXstockMultiplierIsCurrentParameters = { shares: '1', multiplier, amount: 80000000n }
 */
export type AssertXstockMultiplierIsCurrentParameters = XstockShares & {
  amount: bigint
  token?: string | undefined
  xstock?: XstockContext | undefined
}

/**
 * Asserts that the multiplier behind a share-sized amount is still current.
 * The chain sees only raw units, so nothing on chain rejects an amount sized with a stale
 * multiplier. Call immediately before authorizing the transaction and again after any further
 * wait. Contacts the authority and commits evidence; requires a durable store. Does not sign,
 * prove, or submit.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`.
 * @param params The share input, the amount it sized, and the token for a bare factor.
 * @returns The latest reading; pass it as `multiplier` to the next assertion to keep its
 *   slot floor.
 * @throws XstockMultiplierChangedError when the factor differs or the shares now round to a
 *   different amount; size the amount again and obtain a new review. XstockReadError when the
 *   authority cannot confirm the multiplier. Throws when the amount does not match its own
 *   shares and multiplier.
 * @example
 * const latest = await assertXstockMultiplierIsCurrent(client, { shares, multiplier, amount })
 */
export async function assertXstockMultiplierIsCurrent(client: XstockActionClient, params: AssertXstockMultiplierIsCurrentParameters): Promise<XstockMultiplier> {
  const { shares, multiplier, amount, token, xstock } = params
  // Reject tampered or mismatched input before spending an authority request on it.
  if (!verifyXstockShares({ shares, multiplier, amount })) throw new Error('Amount does not match its xStock shares and multiplier')
  const { current, latest } = await checkXstockMultiplier(client, { multiplier, token, xstock })
  // A changed factor needs review even when the rounded debit happens to be equal.
  if (!current || !verifyXstockShares({ shares, multiplier: latest, amount })) {
    throw new XstockMultiplierChangedError(multiplier.value, latest)
  }
  return latest
}
