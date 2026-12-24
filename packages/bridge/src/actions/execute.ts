import { planSubject, withBridgeContext } from './internal/clientContext.js'
import * as cctp from '../protocols/cctp/evm.js'
import { execute as executeVerulink } from '../protocols/verulink/source.js'
import { BridgeError } from '../errors/bridgeErrors.js'
import {
  requireAleoClient,
  requireAleoClientWithWallet,
  requireEvmClientWithWallet,
  requireSolanaClientWithWallet,
  type BridgeChainClients,
} from '../connections/resolve.js'
import type { XReserveBurnMode } from '../types/aleo.js'
import type { BridgeReceipt, BridgeRegistry } from '../types/protocol.js'
import type { ExecuteParameters, BridgeExecution } from '../types/actions.js'
import * as aleoHyperlane from '../protocols/hyperlane/aleo.js'
import * as evmHyperlane from '../protocols/hyperlane/evm.js'
import * as solanaHyperlane from '../protocols/hyperlane/solana.js'
import { executeAleoHyperlanePrivateTransfer } from '../protocols/hyperlane/privateTransfer.js'
import { assertUnusedPrivateMintEncoding, hyperlaneRecipient } from '../protocols/hyperlane/privateMint.js'
import * as aleoToEvmXReserve from '../protocols/xreserve/aleoToEvm.js'
import * as evmToAleoXReserve from '../protocols/xreserve/evmToAleo.js'
import { resolveTransferRoute } from './internal/resolveTransferRoute.js'
import { assertRouteNotPaused } from './internal/routePauseGuard.js'
import { createBridgeCheckpoint } from './createBridgeCheckpoint.js'
import type { Transaction } from '@provablehq/veil-core'
import { readDestinationBalance } from './internal/readDestinationBalance.js'
import { parseDecimalAmount } from '../utils/units.js'
import { resolvePrivateMintAddressCommitment } from './internal/privateMintIdentity.js'
import { resolveCircleOptions } from './internal/circleOptions.js'
import { findXReservePrivateMintIdentity } from '../utils/xreservePrivateMintStore.js'
import { recheckXstockSharesOnBroadcast } from '@provablehq/dex-utils/xstock'
import { aleoShareAsset, assertShareAssets, shareAuthority, sharePlan } from './internal/xstockShares.js'

type DeliveryVerification = {
  destinationBalanceBeforeAtomic: string
  expectedDestinationIncreaseAtomic: string
}

function withDeliveryVerification(
  receipt: BridgeReceipt,
  verification: DeliveryVerification | undefined,
): BridgeReceipt {
  return verification
    ? { ...receipt, protocolState: { ...receipt.protocolState, ...verification } }
    : receipt
}

function submissionCheckpoint(params: ExecuteParameters) {
  // Protocol executors emit rich receipts. Reduce them to the documented
  // recovery fields before crossing the application-owned persistence boundary.
  return params.onCheckpoint
    ? async (receipt: import('../types/protocol.js').BridgeReceipt) => {
        await params.onCheckpoint?.(createBridgeCheckpoint(params.plan, receipt))
      }
    : undefined
}

function preparedAleoCheckpoint(
  params: ExecuteParameters,
  verification?: DeliveryVerification,
) {
  // Aleo proving finishes before broadcast. Persisting the immutable proved
  // transaction here closes the crash window between those two operations;
  // recovery can rebroadcast the same transaction id without proving again.
  return params.onCheckpoint
    ? async (transaction: Transaction) => {
        await params.onCheckpoint?.(createBridgeCheckpoint(params.plan, {
          id: transaction.id,
          protocol: params.plan.protocol,
          status: 'SOURCE_SUBMISSION_PENDING',
          protocolState: {
            routeId: params.plan.route.id,
            preparedTransaction: JSON.stringify(transaction),
            ...verification,
          },
        }))
      }
    : undefined
}

function aleoHyperlaneMode(mode: ExecuteParameters['mode']): 'caller' | 'signer' | undefined {
  if (mode == null) return undefined
  if (mode === 'caller' || mode === 'signer') return mode
  throw new BridgeError(`Aleo Hyperlane does not support execution mode "${mode}"`)
}

function xReserveBurnMode(mode: ExecuteParameters['mode']): XReserveBurnMode | undefined {
  if (mode == null) return undefined
  if (mode === 'private' || mode === 'public' || mode === 'public-as-signer') return mode
  throw new BridgeError(`Aleo xReserve does not support execution mode "${mode}"`)
}

/**
 * Begins a cross-chain transfer by committing funds on the source chain.
 *
 * Token transfers may first require the source wallet to approve the bridge
 * contract. The action then submits the deposit, burn, or dispatch that commits
 * the asset to the selected bridge provider.
 *
 * The returned receipt identifies the in-progress transfer. Once the source
 * transaction is accepted, the transfer may no longer be reversible. Each
 * submitted transaction may incur a network fee even if a later stage fails.
 *
 * @param registry Supported chains, assets, and bridge provider deployments.
 * @param clients Network and wallet access for the source and destination chains.
 * @param params Transfer details, source wallet preferences, and an optional callback for saving recovery information.
 * @param fetcher Optional provider HTTP implementation. Defaults to global fetch.
 * @returns The submitted transaction identifier and the initial state of the in-progress transfer.
 * @throws BridgeError When the transfer is unsupported, the connected wallet cannot authorize it, funds or fees are insufficient, a standalone local private mint omits its identity store, or submission fails.
 * @throws XstockMultiplierChangedError When a share plan's multiplier or rounded debit no longer matches the authority; nothing is signed or broadcast. XstockReadError when the authority cannot confirm it.
 * @example const execution = await execute(registry, clients, { plan, onCheckpoint: saveCheckpoint })
 */
export async function execute(
  registry: BridgeRegistry,
  clients: BridgeChainClients,
  params: ExecuteParameters,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<BridgeExecution> {
  clients = withBridgeContext(clients, 'execute', planSubject(params.plan))
  if (params.hyperlanePrivateTransfer !== undefined) {
    if (params.mode !== undefined && params.mode !== 'private') throw new BridgeError('Private Hyperlane execution conflicts with the selected public mode')
    if (params.gasPaymentMicrocredits !== undefined) throw new BridgeError('Private Hyperlane hook payments come from its approved private quote')
    return { kind: 'aleo-hyperlane', ...await executeAleoHyperlanePrivateTransfer(registry, clients, {
      ...params.hyperlanePrivateTransfer, plan: params.plan, privateFee: params.privateFee,
      skipRouteStatus: params.skipRouteStatus, onCheckpoint: params.onCheckpoint, onProgress: params.onProgress,
    }) }
  }

  // Refuse a halted route before any wallet interaction so a pause costs the
  // caller no proving time or fees.
  if (!params.skipRouteStatus) await assertRouteNotPaused(registry, clients, params.plan.route.id)
  // A share plan was sized by a multiplier the chain never sees. Confirm it before any wallet
  // interaction, and again once an Aleo source finishes proving. Progress handlers run ahead of
  // the prepared checkpoint, so a vetoed transaction is never saved for rebroadcast.
  if (params.plan.xstockShares) {
    // The protocol executors move the registry's deployed token, so validate the shares against
    // the registry's assets rather than the descriptors the plan carries.
    const { route, sourceAsset, destinationAsset } = resolveTransferRoute(registry, params.plan)
    // Verify the plan still describes its own amount before trusting any of its share data.
    const shares = sharePlan(registry, sourceAsset, destinationAsset, params.plan.amountIn, params.plan.xstockShares)
    // Detach the plan before the authority request so the amount confirmed is the amount
    // executed, whatever the caller does to its own object while that request is pending.
    const plan = { ...params.plan, route, sourceAsset, destinationAsset, xstockShares: shares }
    const { asset, token } = aleoShareAsset(registry, sourceAsset, destinationAsset)
    const authority = shareAuthority(registry, clients, asset, route.environment, params.xstock)
    const onProgress = await recheckXstockSharesOnBroadcast(authority.client, {
      ...shares,
      amount: parseDecimalAmount(plan.amountIn, sourceAsset.decimals),
      token,
      xstock: authority.xstock,
      onProgress: params.onProgress,
      check: (latest) => assertShareAssets(registry, sourceAsset, destinationAsset, latest),
    })
    params = { ...params, plan, onProgress }
  }
  // The selected route, not caller-supplied chain branching, determines which
  // protocol implementation and wallet capability may commit the funds.
  if (params.plan.protocol === 'cctp') return cctp.execute(registry, clients, fetcher, params)
  if (params.plan.protocol === 'verulink') return executeVerulink(registry, clients, params)
  await assertUnusedPrivateMintEncoding(registry, clients, params.plan)
  const chain = resolveTransferRoute(registry, params.plan).sourceChain
  const chainId = chain.id
  const onSubmitted = submissionCheckpoint(params)

  if (params.plan.protocol === 'hyperlane' && chain.family === 'evm') {
    const execution = await evmHyperlane.execute(
      registry,
      requireEvmClientWithWallet(registry, clients, chainId, 'execute Hyperlane transfer'),
      {
        plan: params.plan,
        recipientBytes32: hyperlaneRecipient(registry, params.plan),
        pollingIntervalMs: params.pollingIntervalMs,
        confirmationTimeoutMs: params.confirmationTimeoutMs,
        onSubmitted,
      },
    )
    return { kind: 'evm-hyperlane', ...execution }
  }
  if (params.plan.protocol === 'hyperlane' && chain.family === 'solana') {
    const execution = await solanaHyperlane.execute(
      registry,
      requireSolanaClientWithWallet(registry, clients, chainId, 'execute Hyperlane transfer'),
      {
        plan: params.plan,
        pollingIntervalMs: params.pollingIntervalMs,
        confirmationTimeoutMs: params.confirmationTimeoutMs,
        onSubmitted,
      },
    )
    return { kind: 'solana-hyperlane', ...execution }
  }
  if (params.plan.protocol === 'hyperlane' && chain.family === 'aleo') {
    const client = requireAleoClientWithWallet(registry, clients, chainId, 'execute Hyperlane transfer')
    // Hyperlane's explorer does not index every Aleo-origin route reliably.
    // Capture a destination balance baseline so delivery can still be verified
    // from the destination chain when no canonical message id is available.
    const destinationBalanceBefore = await readDestinationBalance(registry, clients, params.plan)
    const verification = destinationBalanceBefore === undefined
      ? undefined
      : {
          destinationBalanceBeforeAtomic: destinationBalanceBefore.toString(),
          expectedDestinationIncreaseAtomic: parseDecimalAmount(
            params.plan.amountIn,
            params.plan.destinationAsset.decimals,
          ).toString(),
        }
    const onAleoSubmitted = params.onCheckpoint
      ? async (receipt: BridgeReceipt) => {
          await params.onCheckpoint?.(createBridgeCheckpoint(
            params.plan,
            withDeliveryVerification(receipt, verification),
          ))
        }
      : undefined
    // The Aleo hook checks its relayer payment for exact equality on-chain.
    // Read it immediately before proving unless the caller deliberately pinned
    // a value, minimizing failures caused by an oracle update.
    const gasPaymentMicrocredits = params.gasPaymentMicrocredits ?? (await aleoHyperlane.quote(
      registry,
      requireAleoClient(registry, clients, chainId).publicClient,
      { routeId: params.plan.route.id },
    )).paymentMicrocredits
    const execution = await aleoHyperlane.execute(registry, client.walletClient, {
      plan: params.plan,
      mode: aleoHyperlaneMode(params.mode),
      privateFee: params.privateFee,
      gasPaymentMicrocredits,
      onSubmitted: onAleoSubmitted,
      onProgress: params.onProgress,
      onPrepared: preparedAleoCheckpoint(params, verification),
    })
    return {
      kind: 'aleo-hyperlane',
      ...execution,
      receipt: withDeliveryVerification(execution.receipt, verification),
    }
  }
  if (params.plan.protocol === 'xreserve' && chain.family === 'evm') {
    const circleOptions = resolveCircleOptions(params)
    // A quoted plan carries the identity reserved while quoting. Reject any
    // conflicting nonce source so the deposit never diverges from the quote.
    const quotedCommitment = params.plan.circle?.privateMintAddressCommitment
    if (quotedCommitment !== undefined && circleOptions.privateMintAddressCommitment !== undefined
      && circleOptions.privateMintAddressCommitment !== quotedCommitment) {
      throw new BridgeError('Private mint address commitment does not match the quoted plan')
    }
    if (quotedCommitment !== undefined
      && (circleOptions.walletPreparedDeposit !== undefined || circleOptions.privateMintSecretNonce !== undefined)) {
      throw new BridgeError('The quoted plan reserved a local private mint identity. Quote again with the wallet preparation or legacy secret nonce.')
    }
    const suppliedCommitment = circleOptions.privateMintAddressCommitment ?? quotedCommitment
    // A commitment the caller supplied, on this call or while quoting, is
    // caller-managed: the caller retains its scalar, so no store needs to hold
    // it. A store-managed commitment must resolve before the first source
    // signature. Either way, a stored identity must name the plan's recipient.
    if (params.plan.mintMode === 'private' && suppliedCommitment !== undefined
      && circleOptions.walletPreparedDeposit === undefined && circleOptions.privateMintSecretNonce === undefined) {
      const callerManaged = quotedCommitment === undefined || params.plan.circle?.privateMintIdentitySource === 'external'
      const identity = circleOptions.privateMintIdentities === undefined
        ? undefined
        : await findXReservePrivateMintIdentity(circleOptions.privateMintIdentities, suppliedCommitment)
      if (identity === undefined && !callerManaged) {
        throw new BridgeError(circleOptions.privateMintIdentities === undefined
          ? 'Executing a quoted local private mint requires circle.privateMintIdentities. Supply the store that reserved the quoted identity.'
          : 'Private mint identity is not present in the supplied store. Supply the store that reserved this commitment before depositing.')
      }
      if (identity !== undefined && identity.recipient !== params.plan.recipient) {
        throw new BridgeError('Stored private mint identity does not match the transfer recipient')
      }
    }
    // Preserve the wallet's saved identity without allocating a local nonce.
    const privateMintAddressCommitment = circleOptions.walletPreparedDeposit === undefined
      ? await resolvePrivateMintAddressCommitment(
          registry, clients, circleOptions.privateMintIdentities, params.plan,
          suppliedCommitment, circleOptions.privateMintSecretNonce,
        )
      : suppliedCommitment
    const execution = await evmToAleoXReserve.execute(
      registry,
      requireEvmClientWithWallet(registry, clients, chainId, 'execute xReserve transfer'),
      {
        plan: params.plan,
        pollingIntervalMs: params.pollingIntervalMs,
        confirmationTimeoutMs: params.confirmationTimeoutMs,
        onSubmitted,
        walletPreparedDeposit: circleOptions.walletPreparedDeposit,
        privateMintNonceInput: circleOptions.privateMintNonceInput,
        privateMintAddressCommitment,
        privateMintSecretNonce: circleOptions.privateMintSecretNonce,
      },
    )
    return { kind: 'evm-xreserve', ...execution }
  }
  if (params.plan.protocol === 'xreserve' && chain.family === 'aleo') {
    // An Aleo burn is the only caller-authorized step in the outbound xReserve
    // direction. The attestation service and Circle manage EVM delivery.
    const client = requireAleoClientWithWallet(registry, clients, chainId, 'execute xReserve burn')
    const execution = await aleoToEvmXReserve.execute(
      registry,
      client.walletClient,
      {
        plan: params.plan,
        mode: xReserveBurnMode(params.mode),
        userRecord: params.userRecord,
        merkleProof: params.merkleProof,
        publicClient: client.publicClient,
        privateFee: params.privateFee,
        onSubmitted,
        onProgress: params.onProgress,
        onPrepared: preparedAleoCheckpoint(params),
      },
      fetcher,
    )
    return { kind: 'aleo-xreserve', ...execution }
  }

  throw new BridgeError(`Unsupported ${params.plan.protocol} source chain family: ${chain.family}`)
}
