import { createTransferId, planSubject, withBridgeContext } from './internal/clientContext.js'
import { readWithdrawalFee } from '../protocols/xreserve/aleoToEvm.js'
import { quote as quoteVerulink } from '../protocols/verulink/quote.js'
import * as cctp from '../protocols/cctp/evm.js'
import { BridgeError } from '../errors/bridgeErrors.js'
import {
  requireAleoClient,
  requireEvmClient,
  requireSolanaClient,
  type BridgeChainClients,
} from '../connections/resolve.js'
import type { BridgePlan, BridgeRegistry, PrepareParameters } from '../types/protocol.js'
import type { QuoteParameters, BridgeQuote, BridgeQuotePricing } from '../types/actions.js'
import { getRouteStatus } from './getRouteStatus.js'
import * as aleoHyperlane from '../protocols/hyperlane/aleo.js'
import * as evmHyperlane from '../protocols/hyperlane/evm.js'
import * as solanaHyperlane from '../protocols/hyperlane/solana.js'
import { assertUnusedPrivateMintEncoding, hyperlaneRecipient } from '../protocols/hyperlane/privateMint.js'
import * as evmToAleoXReserve from '../protocols/xreserve/evmToAleo.js'
import { resolveTransferRoute } from './internal/resolveTransferRoute.js'
import { formatDecimalAmount, parseDecimalAmount } from '../utils/units.js'
import { prepare } from './prepare.js'
import { resolvePrivateMintAddressCommitment } from './internal/privateMintIdentity.js'
import { resolveCircleOptions } from './internal/circleOptions.js'
import { sizeShareTransfer } from './internal/xstockShares.js'

/**
 * Calculates the funds and fees required to begin a cross-chain transfer.
 *
 * The caller supplies the intended source, destination, amount, recipient, and
 * optional provider. The result includes both the validated transfer plan and
 * the bridge and network costs the selected provider can determine. Depending
 * on the route, it also reports the expected destination amount, wallet
 * balance, and token approval requirements.
 *
 * Routes with live pricing read current network and provider state; other routes
 * return their configured costs. The action does not request a wallet signature
 * or move funds.
 *
 * An xStock amount may be given in displayed shares as `amount: { shares }`. The
 * shares are converted once with a fresh multiplier from the configured authority,
 * which commits its evidence, and the plan records them as `xstockShares`; every
 * other amount stays in raw units. `execute` rechecks that multiplier before signing.
 *
 * @param registry Supported chains, assets, and bridge provider deployments.
 * @param clients Network access for the chains involved in the transfer.
 * @param params Transfer details whose current cost and requirements are calculated.
 * @param fetcher Optional provider HTTP implementation. Defaults to global fetch.
 * @returns The amount expected at the destination and the known bridge, network, and approval costs.
 * @throws BridgeError When the selected provider cannot quote the transfer, required network access is unavailable, a standalone local private mint omits `circle.privateMintIdentities`, or a share amount has no authority configured or names assets outside the multiplier's binding.
 * @throws XstockReadError When a share amount's multiplier is unavailable, expired, pending an issuer update, or lacks a durable store; it is never assumed to be one.
 * @example const result = await quote(registry, clients, { source, destination, amount: '1', recipient })
 */
export async function quote(
  registry: BridgeRegistry,
  clients: BridgeChainClients,
  params: QuoteParameters,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<BridgeQuote> {
  // Build the canonical plan before reading live prices. The returned plan is
  // the exact value the caller passes to execution and stores in progress.
  const request = await resolveAmount(registry, clients, params)
  const transferId = createTransferId()
  const prepared = { ...prepare(registry, request), ...(transferId ? { transferId } : {}) }
  clients = withBridgeContext(clients, 'quote', planSubject(prepared))
  await assertUnusedPrivateMintEncoding(registry, clients, prepared)
  // Pause flags are read alongside the price so a halted route is reported
  // with the quote rather than discovered at execution.
  const [routeStatus, priced] = await Promise.all([
    getRouteStatus(registry, clients, { routeId: prepared.route.id }),
    quoteRoute(registry, clients, params, fetcher, prepared),
  ])
  return { ...priced, paused: routeStatus.paused, routeStatus }
}

/** Reduces a quote request to the raw-unit request `prepare` takes, converting a share amount once. */
async function resolveAmount(registry: BridgeRegistry, clients: BridgeChainClients, params: QuoteParameters): Promise<PrepareParameters> {
  const { amount, xstock, circle: _circle, privateMintSecretNonce: _nonce, ...rest } = params
  if (typeof amount === 'string') return { ...rest, amount }
  if (rest.xstockShares !== undefined) throw new BridgeError('Pass either amount: { shares } or xstockShares, not both')
  // Detach nested caller-owned objects before the authority read.
  const transfer = { ...rest, source: { ...rest.source }, destination: { ...rest.destination }, cctp: rest.cctp && { ...rest.cctp } }
  return { ...transfer, ...await sizeShareTransfer(registry, clients, transfer, amount, xstock) }
}

/** Prices a prepared plan through its protocol helper without reading pause flags. */
async function quoteRoute(
  registry: BridgeRegistry,
  clients: BridgeChainClients,
  params: QuoteParameters,
  fetcher: typeof fetch,
  prepared: BridgePlan,
): Promise<BridgeQuotePricing> {
  if (prepared.protocol === 'verulink') return quoteVerulink(registry, clients, prepared)
  if (prepared.protocol === 'cctp') return cctp.quote(registry, clients, fetcher, { plan: prepared })
  const circleOptions = resolveCircleOptions(params)
  const privateMintIdentities = circleOptions.privateMintIdentities
  // Wallet preparations already reserve their nonce inside the wallet.
  const privateMintAddressCommitment = circleOptions.walletPreparedDeposit === undefined
    ? await resolvePrivateMintAddressCommitment(
        registry, clients, privateMintIdentities, prepared,
        circleOptions.privateMintAddressCommitment, circleOptions.privateMintSecretNonce,
      )
    : circleOptions.privateMintAddressCommitment
  // Carry the commitment and its source so execution can validate local store
  // ownership without treating an external commitment as a new reservation.
  const plan = privateMintAddressCommitment === undefined
    ? prepared
    : {
        ...prepared,
        circle: {
          privateMintAddressCommitment,
          privateMintIdentitySource: circleOptions.privateMintAddressCommitment === undefined ? 'store' as const : 'external' as const,
        },
      }
  const protocolParams = {
    plan,
    walletPreparedDeposit: circleOptions.walletPreparedDeposit,
    privateMintNonceInput: circleOptions.privateMintNonceInput,
    privateMintAddressCommitment,
    privateMintSecretNonce: circleOptions.privateMintSecretNonce,
  }
  // Quote from the source side because that is where funds, approvals, and the
  // first network fee are paid. The validated route selects the protocol helper.
  const chain = resolveTransferRoute(registry, plan).sourceChain
  const chainId = chain.id

  if (plan.protocol === 'hyperlane' && chain.family === 'evm') {
    const client = requireEvmClient(registry, clients, chainId)
    const quote = await evmHyperlane.quote(registry, client, {
      plan,
      recipientBytes32: hyperlaneRecipient(registry, plan),
    })
    return { kind: 'evm-hyperlane', plan, ...quote }
  }
  if (plan.protocol === 'hyperlane' && chain.family === 'solana') {
    const quote = await solanaHyperlane.quote(
      registry,
      requireSolanaClient(registry, clients, chainId),
      protocolParams,
    )
    return { kind: 'solana-hyperlane', plan, ...quote }
  }
  if (plan.protocol === 'hyperlane' && chain.family === 'aleo') {
    const quote = await aleoHyperlane.quote(
      registry,
      requireAleoClient(registry, clients, chainId).publicClient,
      { routeId: plan.route.id },
    )
    return { kind: 'aleo-hyperlane', plan, ...quote }
  }
  if (plan.protocol === 'xreserve' && chain.family === 'evm') {
    const quote = await evmToAleoXReserve.quote(
      registry,
      requireEvmClient(registry, clients, chainId),
      protocolParams,
    )
    return { kind: 'evm-xreserve', plan, ...quote }
  }
  if (plan.protocol === 'xreserve' && chain.family === 'aleo') {
    const { feeAtomic, estimated: liveFee } = await readWithdrawalFee(registry, plan, fetcher)
    const amountAtomic = parseDecimalAmount(plan.amountIn, plan.sourceAsset.decimals)
    const formattedFee = formatDecimalAmount(feeAtomic, plan.sourceAsset.decimals)
    if (amountAtomic <= feeAtomic) {
      throw new BridgeError(`xReserve burn amount must exceed the ${formattedFee} ${plan.sourceAsset.symbol} withdrawal fee`)
    }
    const amountOutAtomic = amountAtomic - feeAtomic
    return {
      kind: 'aleo-xreserve',
      plan,
      routeId: plan.route.id,
      protocol: 'xreserve',
      amountIn: plan.amountIn,
      // xReserve preserves the displayed denomination across USDC and USDCx.
      // The remaining atomic amount is still expressed in source units here;
      // formatting it with destination decimals would change its value.
      amountOut: formatDecimalAmount(amountOutAtomic, plan.sourceAsset.decimals),
      fees: [
        ...plan.fees,
        {
          kind: 'protocol',
          chainId,
          assetId: plan.sourceAsset.id,
          amount: formattedFee,
          estimated: liveFee,
        },
      ],
      status: liveFee ? 'quoted' : 'not-queried',
    }
  }

  throw new BridgeError(`Unsupported ${plan.protocol} source chain family: ${chain.family}`)
}
