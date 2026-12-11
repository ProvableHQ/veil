import type { Client } from '@provablehq/veil-core'
import { verifyXstockShares, type XstockContext, type XstockFactor, type XstockMultiplier, type XstockShares } from '@provablehq/dex-utils/xstock'
import { requireAleoClient, type BridgeChainClients } from '../../connections/resolve.js'
import { BridgeError } from '../../errors/bridgeErrors.js'
import type { BridgeRegistry, ProtocolBridgeAsset } from '../../types/protocol.js'
import { parseDecimalAmount } from '../../utils/units.js'

/**
 * Finds the Aleo representation of an xStock transfer and its canonical token program.
 * Both NVDAx directions have exactly one Aleo endpoint, which names the multiplier binding.
 */
export function aleoShareAsset(registry: BridgeRegistry, sourceAsset: ProtocolBridgeAsset, destinationAsset: ProtocolBridgeAsset): { asset: ProtocolBridgeAsset; token: string } {
  for (const asset of [sourceAsset, destinationAsset]) {
    const chain = registry.chains.find((entry) => entry.id === asset.chainId)
    if (chain?.family === 'aleo' && asset.privacy?.program) return { asset, token: `${asset.privacy.program}/0` }
  }
  throw new BridgeError('Share amounts require an Aleo endpoint with a canonical token program')
}

/**
 * Verifies that both bridge representations belong to the multiplier's identity.
 * A reading is matched by token program, Solana mint, and environment, never by symbol; either
 * multiplier form must agree with both assets' decimals.
 */
export function assertShareAssets(registry: BridgeRegistry, sourceAsset: ProtocolBridgeAsset, destinationAsset: ProtocolBridgeAsset, multiplier: XstockMultiplier | XstockFactor): void {
  if (!multiplier || typeof multiplier !== 'object') throw new BridgeError('Expected an xStock multiplier; a missing multiplier is never factor one')
  for (const asset of [sourceAsset, destinationAsset]) {
    if (asset.decimals !== multiplier.decimals) throw new BridgeError(`Bridge asset ${asset.id} does not match the xStock multiplier decimals`)
    if (!('token' in multiplier)) continue
    const chain = registry.chains.find((entry) => entry.id === asset.chainId)
    const matches = chain?.family === 'aleo'
      ? `${asset.privacy?.program}/0` === multiplier.token
      : chain?.family === 'solana' && asset.locator?.kind === 'solana-mint' && asset.locator.value === multiplier.sourceMint
    if (!matches || chain?.environment !== multiplier.network) {
      throw new BridgeError(`Bridge asset ${asset.id} does not match the xStock binding`)
    }
  }
}

/** Validates share data against the raw amount it claims to describe, and detaches it from the caller. */
export function sharePlan(registry: BridgeRegistry, sourceAsset: ProtocolBridgeAsset, destinationAsset: ProtocolBridgeAsset, amount: string, input: XstockShares): XstockShares {
  if (!input || typeof input.shares !== 'string') throw new BridgeError('Invalid xStock share input')
  assertShareAssets(registry, sourceAsset, destinationAsset, input.multiplier)
  if (!verifyXstockShares({ ...input, amount: parseDecimalAmount(amount, sourceAsset.decimals) })) {
    throw new BridgeError('Bridge amount does not match its xStock shares and multiplier')
  }
  return { shares: input.shares, multiplier: { ...input.multiplier } }
}

/**
 * Resolves the Aleo client and authority wiring used to read or confirm a multiplier.
 * The network comes from that client's transport and must be the route's environment.
 */
export function shareAuthority(
  registry: BridgeRegistry, clients: BridgeChainClients, asset: ProtocolBridgeAsset, environment: string, override: XstockContext | undefined,
): { client: Pick<Client, 'transport'>; xstock: XstockContext } {
  const client = requireAleoClient(registry, clients, asset.chainId).publicClient
  const xstock = override ?? (client as Client & { xstock?: XstockContext }).xstock
  if (!xstock) {
    throw new BridgeError('Share amounts require an xStock authority; configure createBridgeClient({ xstock: { baseUrl, store } }), extend the Aleo client with xstockActions, or pass xstock')
  }
  if (client.transport?.config.network !== environment) throw new BridgeError('The Aleo client network does not match the transfer route')
  return { client, xstock }
}
