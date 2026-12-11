import { checkXstockMultiplier, type CheckXstockMultiplierParameters, type CheckXstockMultiplierReturnType } from '../actions/checkXstockMultiplier.js'
import { confirmXstockShares, type ConfirmXstockSharesParameters } from '../actions/confirmXstockShares.js'
import { getXstockMultiplier, type GetXstockMultiplierParameters } from '../actions/getXstockMultiplier.js'
import { guardXstockShares, type GuardXstockSharesParameters } from '../actions/guardXstockShares.js'
import { prepareXstockShares, type PrepareXstockSharesParameters, type PrepareXstockSharesReturnType } from '../actions/prepareXstockShares.js'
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
 * @property prepareXstockShares Sizes a raw amount from displayed shares.
 * @property confirmXstockShares Confirms a share-sized amount before authorization, throwing when it changed.
 * @property guardXstockShares Confirms a share-sized amount now and again before broadcast.
 * @example
 * const actions: XstockActions = xstockActions({ baseUrl })(client)
 */
export type XstockActions = {
  xstock: XstockContext
  getXstockMultiplier: (params: Omit<GetXstockMultiplierParameters, 'xstock'>) => Promise<XstockMultiplier>
  checkXstockMultiplier: (params: Omit<CheckXstockMultiplierParameters, 'xstock'>) => Promise<CheckXstockMultiplierReturnType>
  prepareXstockShares: (params: Omit<PrepareXstockSharesParameters, 'xstock'>) => Promise<PrepareXstockSharesReturnType>
  confirmXstockShares: (params: Omit<ConfirmXstockSharesParameters, 'xstock'>) => Promise<XstockMultiplier>
  guardXstockShares: (params: Omit<GuardXstockSharesParameters, 'xstock'>) => Promise<ProvingProgressHandler>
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
    prepareXstockShares: (params) => prepareXstockShares(client, { ...params, xstock }),
    confirmXstockShares: (params) => confirmXstockShares(client, { ...params, xstock }),
    guardXstockShares: (params) => guardXstockShares(client, { ...params, xstock }),
  })
}
