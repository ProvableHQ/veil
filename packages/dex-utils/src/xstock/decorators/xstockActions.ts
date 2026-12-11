import { checkXstockMultiplier, type CheckXstockMultiplierParameters, type CheckXstockMultiplierReturnType } from '../actions/checkXstockMultiplier.js'
import { assertXstockMultiplierIsCurrent, type AssertXstockMultiplierIsCurrentParameters } from '../actions/assertXstockMultiplierIsCurrent.js'
import { getXstockMultiplier, type GetXstockMultiplierParameters } from '../actions/getXstockMultiplier.js'
import { recheckXstockSharesOnBroadcast, type RecheckXstockSharesOnBroadcastParameters } from '../actions/recheckXstockSharesOnBroadcast.js'
import { xstockSharesToToken, type XstockSharesToTokenParameters, type XstockSharesToTokenReturnType } from '../actions/xstockSharesToToken.js'
import type { ProvingProgressHandler } from '@provablehq/veil-core'
import type { XstockActionClient } from '../actions/internal.js'
import { createXstockContext, type XstockActionsConfig, type XstockContext } from '../internal/context.js'
import type { XstockMultiplier } from '../types.js'

/**
 * Lists what xstockActions adds to a client.
 * @property xstock Authority wiring shared by every xStock action on this client; pass it as
 *   `xstock` to an action called on a bare client.
 * @property getXstockMultiplier Reads the authoritative multiplier for a token.
 * @property checkXstockMultiplier Reports whether a relied-on multiplier still holds.
 * @property xstockSharesToToken Converts displayed shares to the raw token amount to spend.
 * @property assertXstockMultiplierIsCurrent Asserts a share-sized amount's multiplier before authorization, throwing when it changed.
 * @property recheckXstockSharesOnBroadcast Checks a share-sized amount now and again before broadcast.
 * @example
 * const actions: XstockActions = xstockActions({ baseUrl })(client)
 */
export type XstockActions = {
  xstock: XstockContext
  getXstockMultiplier: (params: Omit<GetXstockMultiplierParameters, 'xstock'>) => Promise<XstockMultiplier>
  checkXstockMultiplier: (params: Omit<CheckXstockMultiplierParameters, 'xstock'>) => Promise<CheckXstockMultiplierReturnType>
  xstockSharesToToken: (params: Omit<XstockSharesToTokenParameters, 'xstock'>) => Promise<XstockSharesToTokenReturnType>
  assertXstockMultiplierIsCurrent: (params: Omit<AssertXstockMultiplierIsCurrentParameters, 'xstock'>) => Promise<XstockMultiplier>
  recheckXstockSharesOnBroadcast: (params: Omit<RecheckXstockSharesOnBroadcastParameters, 'xstock'>) => Promise<ProvingProgressHandler>
}

/**
 * Builds the xStock decorator for `client.extend()`.
 * Creates one authority context, shared by every client the decorator extends, so the registry
 * is loaded once and evidence ordering is common to them. Building it contacts nothing.
 * @param config Trusted authority origin, evidence store, and optional HTTP settings.
 * @returns A decorator: pass it to `client.extend(...)`.
 * @throws When `baseUrl` is missing.
 * @example
 * const client = createPublicClient({ transport }).extend(xstockActions({ baseUrl: walletServicesUrl, store }))
 * const multiplier = await client.getXstockMultiplier({ token: 'shield_arc22_nvdax.aleo' })
 */
export function xstockActions(config: XstockActionsConfig) {
  const xstock = createXstockContext(config)
  return (client: XstockActionClient): XstockActions => ({
    xstock,
    // The network is read from the client on every call, so switching chains re-targets the binding.
    getXstockMultiplier: (params) => getXstockMultiplier(client, { ...params, xstock }),
    checkXstockMultiplier: (params) => checkXstockMultiplier(client, { ...params, xstock }),
    xstockSharesToToken: (params) => xstockSharesToToken(client, { ...params, xstock }),
    assertXstockMultiplierIsCurrent: (params) => assertXstockMultiplierIsCurrent(client, { ...params, xstock }),
    recheckXstockSharesOnBroadcast: (params) => recheckXstockSharesOnBroadcast(client, { ...params, xstock }),
  })
}
