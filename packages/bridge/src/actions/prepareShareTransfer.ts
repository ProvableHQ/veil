import { parseXstockShares, xstockSharesToToken, type XstockContext, type XstockFactor, type XstockMultiplier } from '@provablehq/dex-utils/xstock'
import type { BridgeChainClients } from '../connections/resolve.js'
import { prepare } from './prepare.js'
import { aleoShareAsset, assertShareAssets, shareAuthority } from './internal/xstockShares.js'
import type { BridgeRegistry, BridgePlan, PrepareParameters } from '../types/protocol.js'
import { formatDecimalAmount } from '../utils/units.js'

/**
 * Describes a bridge transfer whose amount is given in displayed xStock shares.
 * Takes every transfer field of `prepare` except `amount`, which is derived from the shares.
 * @property shares Positive decimal share input of at most 1024 characters, converted once to a
 *   u128 raw debit and rounded down.
 * @property multiplier Reading or `{ value, decimals }` factor to size the amount with. Defaults
 *   to a fresh signing-grade reading from the configured authority. Supply one when the caller
 *   sourced or already reviewed the factor; `execute` still re-checks it before signing.
 * @property xstock Authority wiring. Defaults to the bridge client's `xstock` configuration, or
 *   the Aleo public client's when it was extended with xstockActions.
 * @example
 * const params: PrepareShareTransferParameters = { source: { chain: 'solana', asset: 'nvdax' }, destination: { chain: 'aleo', asset: 'nvdax' }, shares: '1', recipient }
 */
export type PrepareShareTransferParameters = Omit<PrepareParameters, 'amount' | 'xstockShares'> & {
  shares: string
  multiplier?: XstockMultiplier | XstockFactor | undefined
  xstock?: XstockContext | undefined
}

/**
 * Prepares an xStock bridge plan from displayed shares while keeping protocol amounts raw.
 * Validates both bridge representations against the authoritative binding, never a symbol, and
 * returns an ordinary plan whose `xstockShares` records the share input. `execute` re-checks
 * that multiplier before signing; pass `plan.amountIn` and `plan.xstockShares` to `quote` to
 * price the same transfer. Reads the multiplier authority and commits its evidence unless a
 * multiplier is supplied; never signs or submits.
 * @param registry Reviewed bridge route and asset catalog.
 * @param clients Chain clients; the Aleo public client names the network the multiplier is read for.
 * @param params Transfer endpoints, recipient, and share input.
 * @returns A raw bridge plan carrying the share input that sized it.
 * @throws BridgeError when the route is unsupported, either representation mismatches the
 *   binding, or no authority is configured. XstockReadError when the multiplier is unavailable,
 *   expired, pending an issuer update, or lacks a durable store; it is never assumed to be one.
 * @example
 * const plan = await prepareShareTransfer(registry, clients, {
 *   source: { chain: 'solana', asset: 'nvdax' }, destination: { chain: 'aleo', asset: 'nvdax' }, shares: '1', recipient,
 * })
 */
export async function prepareShareTransfer(registry: BridgeRegistry, clients: BridgeChainClients, params: PrepareShareTransferParameters): Promise<BridgePlan> {
  // Snapshot caller-owned input before awaiting so later mutation cannot alter the transfer.
  const { shares, multiplier: supplied, xstock, ...rest } = params
  const transfer = { ...rest, source: { ...rest.source }, destination: { ...rest.destination }, cctp: rest.cctp && { ...rest.cctp } }
  // Resolve and validate the ordinary route before requesting multiplier evidence.
  const probe = prepare(registry, { ...transfer, amount: '1' })
  const { asset, token } = aleoShareAsset(registry, probe.sourceAsset, probe.destinationAsset)
  // Apply the multiplier exactly once; the plan and every later stage use raw units.
  let sized: { amount: bigint; multiplier: XstockMultiplier | XstockFactor }
  if (supplied) {
    // A supplied multiplier needs no authority read, so it works without an Aleo client.
    assertShareAssets(registry, probe.sourceAsset, probe.destinationAsset, supplied)
    sized = { amount: parseXstockShares(shares, supplied), multiplier: { ...supplied } }
  } else {
    const authority = shareAuthority(registry, clients, asset, probe.route.environment, xstock)
    sized = await xstockSharesToToken(authority.client, { token, shares, xstock: authority.xstock })
    assertShareAssets(registry, probe.sourceAsset, probe.destinationAsset, sized.multiplier)
  }
  const amount = formatDecimalAmount(sized.amount, probe.sourceAsset.decimals)
  return prepare(registry, { ...transfer, amount, xstockShares: { shares, multiplier: sized.multiplier } })
}
