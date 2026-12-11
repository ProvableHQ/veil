import { readSigningMultiplier, type XstockContext } from '../internal/context.js'
import { equalDecimal, parseMultiplier } from '../internal/multiplier.js'
import { XstockReadError } from '../errors.js'
import type { XstockFactor, XstockMultiplier } from '../types.js'
import { resolveXstock, xstockTokenKey, type XstockActionClient } from './internal.js'

/**
 * Names the multiplier a caller relied on and wants confirmed before authorizing a transaction.
 * @property multiplier Reading from getXstockMultiplier, or a caller-sourced `{ value, decimals }`
 *   factor. A reading also pins its binding, recovery generation, and slot floor.
 * @property token Aleo token program for a caller-sourced factor; ignored for a reading, which
 *   names its own token. Required with a bare factor.
 * @property xstock Authority wiring. Defaults to the client's, attached by xstockActions.
 * @example
 * const params: CheckXstockMultiplierParameters = { multiplier }
 */
export type CheckXstockMultiplierParameters = {
  multiplier: XstockMultiplier | XstockFactor
  token?: string
  xstock?: XstockContext
}

/**
 * Reports whether a relied-on multiplier still holds.
 * @property current True when the latest signing-grade factor equals the supplied one.
 * @property latest The fresh reading; recompute amounts from it and review again when `current`
 *   is false, and pass it to the next check to keep the slot floor.
 * @example
 * const { current, latest }: CheckXstockMultiplierReturnType = await checkXstockMultiplier(client, { multiplier })
 */
export type CheckXstockMultiplierReturnType = { current: boolean; latest: XstockMultiplier }

/**
 * Confirms a multiplier against a fresh signing-grade reading.
 * Call immediately before authorizing a transaction whose amount was derived from shares, and
 * again after any further wait. Contacts the authority and commits evidence; requires a durable
 * store. Does not sign, prove, or submit a transaction.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`.
 * @param params The multiplier relied on, and its token when it is a bare factor.
 * @returns Whether the factor is unchanged, with the latest reading.
 * @throws XstockReadError when the reading belongs to another network (`network-mismatch`), its
 *   binding or recovery generation changed (`binding-changed`), or fresh evidence is unavailable,
 *   regressed, expired, or pending an issuer update.
 * @example
 * const { current, latest } = await checkXstockMultiplier(client, { multiplier })
 * if (!current) throw new Error(`Multiplier changed to ${latest.value}; review the amount again`)
 */
export async function checkXstockMultiplier(client: XstockActionClient, params: CheckXstockMultiplierParameters): Promise<CheckXstockMultiplierReturnType> {
  const { context, network } = resolveXstock(client, params.xstock)
  const supplied = params.multiplier
  if (!supplied || typeof supplied !== 'object') throw new Error('Expected the xStock multiplier to check')
  if ('token' in supplied) {
    // A reading pins the identity it was issued for; never re-target it to another token.
    const reading = parseMultiplier(supplied)
    if (reading.network !== network) throw new XstockReadError('network-mismatch')
    const latest = await readSigningMultiplier(context, network, reading.token, reading)
    return { current: equalDecimal(reading.value, latest.value), latest }
  }
  if (params.token === undefined) throw new Error('A caller-sourced multiplier requires token to identify its xStock')
  const latest = await readSigningMultiplier(context, network, xstockTokenKey(params.token))
  return { current: supplied.decimals === latest.decimals && equalDecimal(supplied.value, latest.value), latest }
}
