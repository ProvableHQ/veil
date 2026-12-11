import type { XstockClient, PreparedXstockAmount } from '@provablehq/veil-xstock'
import { prepare } from './prepare.js'
import type { BridgeRegistry, BridgePlan, PrepareParameters } from '../types/protocol.js'
import { formatDecimalAmount } from '../utils/units.js'

/**
 * Describes an explicit share-denominated bridge preparation.
 * @property xstocks Trusted multiplier reader with shared durable evidence storage.
 * @property tokenKey Canonical Aleo token key identifying both bridge representations; wrapper transitions support token index zero.
 * @property shares Positive decimal share input of at most 1024 characters, converted once to a u128 raw debit.
 * @property spendableAtomic Source account's nonnegative bigint atomic balance, before display conversion.
 * @property transfer Ordinary transfer endpoints and recipient; amount is derived from shares.
 * @example
 * const params: PrepareShareTransferParameters = { xstocks, tokenKey: 'shield_arc22_nvdax.aleo/0', shares: '1', spendableAtomic: 100000000n, transfer }
 */
export type PrepareShareTransferParameters = {
  xstocks: XstockClient
  tokenKey: string
  shares: string
  spendableAtomic: bigint
  transfer: Omit<PrepareParameters, 'amount'>
}

/**
 * Prepares an xStock bridge plan from explicit shares while preserving raw protocol amounts.
 * Validates source and destination against the authoritative binding, never a symbol.
 * The caller revalidates the intent immediately before authorization and rebuilds the plan
 * and quote if reconfirmation is required. This action reads metadata but never signs.
 * @param registry Reviewed bridge route and asset catalog.
 * @param params Share input, source spendability, and transfer endpoints.
 * @returns Raw bridge plan and the separate share intent retained for review and revalidation.
 * @throws When either representation mismatches the binding, metadata is unavailable, or preparation fails.
 * @example
 * const { plan, intent } = await prepareShareTransfer(registry, { xstocks, tokenKey: 'shield_arc22_nvdax.aleo/0', shares: '1', spendableAtomic: 100000000n, transfer })
 */
export async function prepareShareTransfer(registry: BridgeRegistry, params: PrepareShareTransferParameters): Promise<{ plan: BridgePlan; intent: PreparedXstockAmount }> {
  params = { ...params, transfer: { ...params.transfer, source: { ...params.transfer.source }, destination: { ...params.transfer.destination }, cctp: params.transfer.cctp && { ...params.transfer.cctp } } }
  // Resolve and validate the ordinary route before requesting multiplier evidence.
  const probe = prepare(registry, { ...params.transfer, amount: '1' })
  const intent = await params.xstocks.prepare({ tokenKey: params.tokenKey, network: probe.route.environment, shares: params.shares, spendableAtomic: params.spendableAtomic })
  const { binding } = intent.context
  for (const asset of [probe.sourceAsset, probe.destinationAsset]) {
    const chain = registry.chains.find((entry) => entry.id === asset.chainId)
    const matches = chain?.family === 'aleo'
      ? asset.privacy?.program === binding.tokenKey.split('/')[0] && binding.tokenKey.endsWith('/0')
      : chain?.family === 'solana' && asset.locator?.kind === 'solana-mint' && asset.locator.value === binding.sourceMint
    if (!matches || chain?.environment !== binding.network || asset.decimals !== binding.decimals) {
      throw new Error(`Bridge asset ${asset.id} does not match the xStock binding`)
    }
  }
  const plan = prepare(registry, { ...params.transfer, amount: formatDecimalAmount(intent.atomicAmount, probe.sourceAsset.decimals) })
  return { plan, intent }
}
