import type { Client } from '@provablehq/veil-core'
import { getXstockMultiplier as readXstockMultiplier, type XstockContext, type XstockMultiplier } from '@provablehq/dex-utils/xstock'
import type { ApiClient } from '../../api/client.js'
import { tokenData } from '../../utils/tokens.js'
import { assertTokenMultiplier, getXstockTokenKey } from '../../utils/xstock.js'

/**
 * Selects a DEX token whose xStock multiplier is read.
 * @property token Token symbol (`NVDAx`), token id field literal, or underlying Aleo program
 *   (`shield_arc22_nvdax.aleo`). Symbols and ids are resolved through the DEX API.
 * @property forSigning Requires a signing-grade reading: evidence at most thirty seconds old, no
 *   pending issuer update, and a durable evidence store. Defaults to false, which suits
 *   displaying balances.
 * @property api DEX API client used to resolve a symbol or id. Defaults to the decorated
 *   client's API; not consulted for a program id.
 * @property xstock Authority wiring. Defaults to the decorated client's `xstock` configuration.
 * @example
 * const params: GetXstockShareMultiplierParameters = { token: 'NVDAx' }
 */
export type GetXstockShareMultiplierParameters = {
  token: string
  forSigning?: boolean
  api?: ApiClient
  xstock?: XstockContext
}

/**
 * Reads the authoritative xStock multiplier for a DEX token on the client's network.
 * Resolves the token through the DEX API when given a symbol or id, then contacts the
 * configured Wallet Services authority and commits its evidence. Does not sign or submit.
 * @param client Client whose transport names the Aleo network.
 * @param params Token, required freshness, and optional API or authority overrides.
 * @returns A plain-data reading for formatXstockShares, parseXstockShares, and quote.
 * @throws When the token is unknown or has no underlying program, its decimals conflict with
 *   the authority binding, or XstockReadError reports unusable evidence. A missing multiplier
 *   is never reported as factor one.
 * @example
 * const multiplier = await getXstockShareMultiplier(client, { token: 'NVDAx', api, xstock })
 * const shares = formatXstockShares(balance.private, multiplier)
 */
export async function getXstockShareMultiplier(client: Client, params: GetXstockShareMultiplierParameters): Promise<XstockMultiplier> {
  // A program id already names the binding; symbols and ids need DEX metadata first.
  if (/\.aleo(?:\/\d+)?$/.test(params.token)) {
    return readXstockMultiplier(client, { token: params.token, forSigning: params.forSigning, xstock: params.xstock })
  }
  const api = params.api ?? (client as Client & { api?: ApiClient }).api
  if (!api) throw new Error('Resolving a token symbol or id requires a DEX API client; configure shieldSwapActions({ api: {} }) or pass api')
  // Capture the network before awaiting so the reading is checked against the client that asked.
  const network = String(client.transport.config.network)
  const token = await tokenData(api, params.token)
  const multiplier = await readXstockMultiplier(client, { token: getXstockTokenKey(token), forSigning: params.forSigning, xstock: params.xstock })
  // DEX metadata must agree with the authority binding before the reading is trusted for this token.
  assertTokenMultiplier(token, network, multiplier)
  return multiplier
}
