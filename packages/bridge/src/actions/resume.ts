import { isHash, type Hash } from 'viem'
import { planSubject, withBridgeContext } from './internal/clientContext.js'
import * as cctp from '../protocols/cctp/evm.js'
import { context as verulinkContext } from '../protocols/verulink/common.js'
import { validateAleoSource } from '../protocols/verulink/packets.js'
import type { Transaction } from '@provablehq/veil-core'
import { execute as executeVerulink } from '../protocols/verulink/source.js'
import { classifyBroadcastError, DuplicateTransactionError } from '@provablehq/veil-core'
import { requireAleoClient, requireEvmClientWithWallet, type BridgeChainClients } from '../connections/resolve.js'
import { BridgeError } from '../errors/bridgeErrors.js'
import * as evmHyperlane from '../protocols/hyperlane/evm.js'
import { validatePreparedPrivateTransfer } from '../protocols/hyperlane/privateTransfer.js'
import { hyperlaneRecipient, privateClaimStatus } from '../protocols/hyperlane/privateMint.js'
import * as evmToAleoXReserve from '../protocols/xreserve/evmToAleo.js'
import type { ResumeParameters, BridgeExecution } from '../types/actions.js'
import type { BridgeRegistry, BridgeReceipt } from '../types/protocol.js'
import { createBridgeCheckpoint } from './createBridgeCheckpoint.js'
import { resolveTransferRoute } from './internal/resolveTransferRoute.js'
import { resolveCircleOptions } from './internal/circleOptions.js'
import { assertRouteNotPaused } from './internal/routePauseGuard.js'
import { confirmSharePlan } from './internal/xstockShares.js'

/**
 * Submits the source-chain transaction left unfinished after an interruption.
 *
 * This applies when a token approval succeeded without the following deposit,
 * or an Aleo transaction was fully proved before the application stopped. Only
 * the pending submission continues. A proved Aleo transaction may be
 * rebroadcast byte-for-byte with the same transaction identifier, so recovery
 * cannot create a second transfer. Verulink approval-only EVM recovery refuses
 * automatic resubmission until the wallet's source transaction is reconciled.
 *
 * A transfer sized in xStock shares has its multiplier confirmed against the
 * authority first, which contacts that authority and commits evidence.
 *
 * The action may request authorization from the source wallet. A submitted
 * transaction can commit funds and incur a network fee.
 *
 * @param registry Supported chains, assets, and bridge provider deployments.
 * @param clients Network and wallet access for the source chain.
 * @param params Recovered transfer state, confirmation controls, and an optional callback for saving the new submission.
 * @param fetcher Optional provider HTTP implementation. Defaults to global fetch.
 * @returns The submitted transaction identifier and updated progress, or observed private Hyperlane destination state when its encoding is already recognized.
 * @throws BridgeError When no source transaction remains to be submitted, required wallet access is unavailable, or submission fails.
 * @throws XstockMultiplierChangedError When a share-sized transfer's multiplier or rounded debit changed since it was prepared; nothing is sent, so discard the checkpoint and quote again. XstockReadError when the authority cannot confirm it.
 * @example const execution = await resume(registry, clients, { progress })
 */
export async function resume(
  registry: BridgeRegistry,
  clients: BridgeChainClients,
  params: ResumeParameters,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<BridgeExecution> {
  const { plan, receipt } = params.progress
  if (params.progress.next !== 'resume' || receipt.status !== 'SOURCE_SUBMISSION_PENDING') {
    throw new BridgeError('Bridge progress has no source submission to resume')
  }
  clients = withBridgeContext(clients, 'resume', planSubject(plan))
  // A route paused since the checkpoint was written would reject the
  // rebroadcast on chain, so refuse before touching the wallet or node.
  if (!params.skipRouteStatus) await assertRouteNotPaused(registry, clients, plan.route.id)
  // A share-sized transfer was proved under a multiplier the chain never sees, and an
  // interruption can outlast an issuer update. Confirm it before sending anything.
  await confirmSharePlan(registry, clients, plan, params.xstock)
  if (plan.protocol === 'cctp') return cctp.execute(registry, clients, fetcher, { ...params, plan, resume: receipt })
  const circleOptions = resolveCircleOptions(params)
  const route = resolveTransferRoute(registry, plan)
  const onSubmitted = params.onCheckpoint
    ? async (value: BridgeReceipt) => params.onCheckpoint?.(createBridgeCheckpoint(plan, value))
    : undefined

  if (route.sourceChain.family === 'aleo') {
    // This checkpoint was written after proving and before broadcast. Validate
    // that the serialized transaction carries the saved id before sending bytes
    // to the node; recovery must not substitute or rebuild a transaction.
    const serializedTransaction = receipt.protocolState.preparedTransaction
    if (typeof serializedTransaction !== 'string' || !serializedTransaction) {
      throw new BridgeError('Prepared Aleo recovery is missing its serialized transaction')
    }
    let decoded: unknown
    try {
      decoded = JSON.parse(serializedTransaction)
    } catch (error) {
      throw new BridgeError('Prepared Aleo recovery contains an invalid serialized transaction', { cause: error })
    }
    const transactionId = decoded && typeof decoded === 'object'
      ? (decoded as { id?: unknown }).id
      : undefined
    if (typeof transactionId !== 'string' || transactionId !== receipt.id) {
      throw new BridgeError('Prepared Aleo recovery transaction id does not match its payload')
    }
    const privateHyperlane = receipt.protocolState.sourceFunction === 'transfer_remote_private'
      || (decoded as Transaction).execution?.transitions.some(t => t.function === 'transfer_remote_private')
    if (plan.protocol === 'hyperlane' && privateHyperlane) {
      await validatePreparedPrivateTransfer(registry, clients, plan, decoded as Transaction,
        typeof receipt.protocolState.expectedDestinationIncreaseAtomic === 'string' ? receipt.protocolState.expectedDestinationIncreaseAtomic : undefined)
    }
    if (plan.protocol === 'verulink') validateAleoSource(verulinkContext(registry, clients, plan), plan, decoded as Transaction)
    try {
      const submittedId = await requireAleoClient(
        registry,
        clients,
        route.sourceChain.id,
      ).publicClient.request({
        method: 'sendTransaction',
        params: { transaction: serializedTransaction },
      }) as string
      if (submittedId !== transactionId) {
        throw new BridgeError(`Aleo node returned transaction id ${submittedId}; expected ${transactionId}`)
      }
    } catch (error) {
      if (error instanceof BridgeError) throw error
      const classified = classifyBroadcastError(error, transactionId)
      // Re-broadcasting the identical prepared transaction after a crash is
      // idempotent: the ledger's duplicate response means submission won the
      // race with the process failure.
      if (!(classified instanceof DuplicateTransactionError)) throw classified
    }
    // Once broadcast succeeds (or the node reports the same transaction as a
    // duplicate), discard the serialized bytes and retain only public tracking state.
    const submitted: BridgeReceipt = {
      id: transactionId,
      protocol: plan.protocol,
      status: 'SOURCE_CONFIRMING',
      sourceTxId: transactionId,
      protocolState: {
        routeId: plan.route.id,
        ...(privateHyperlane ? { sourceFunction: 'transfer_remote_private' } : {}),
        ...(typeof receipt.protocolState.destinationBalanceBeforeAtomic === 'string'
          ? { destinationBalanceBeforeAtomic: receipt.protocolState.destinationBalanceBeforeAtomic }
          : {}),
        ...(typeof receipt.protocolState.expectedDestinationIncreaseAtomic === 'string'
          ? { expectedDestinationIncreaseAtomic: receipt.protocolState.expectedDestinationIncreaseAtomic }
          : {}),
      },
    }
    await onSubmitted?.(submitted)
    if (plan.protocol === 'verulink') return { kind: 'aleo-verulink', transactionId, receipt: submitted }
    return plan.protocol === 'hyperlane'
      ? { kind: 'aleo-hyperlane', transactionId, receipt: submitted }
      : { kind: 'aleo-xreserve', transactionId, receipt: submitted }
  }

  if (plan.protocol === 'verulink') return executeVerulink(registry, clients, { ...params, plan, resume: receipt })
  if (route.route.protocol === 'xreserve' && route.sourceChain.family === 'evm') {
    // The EVM protocol helper accepts only approval-complete state here and
    // requotes allowance, fees, and private hook data before depositing.
    const execution = await evmToAleoXReserve.execute(
      registry,
      requireEvmClientWithWallet(registry, clients, route.sourceChain.id, 'resume xReserve transfer'),
      {
        plan,
        resume: receipt,
        pollingIntervalMs: params.pollingIntervalMs,
        confirmationTimeoutMs: params.confirmationTimeoutMs,
        onSubmitted,
        walletPreparedDeposit: circleOptions.walletPreparedDeposit,
        privateMintNonceInput: circleOptions.privateMintNonceInput,
        privateMintSecretNonce: circleOptions.privateMintSecretNonce,
      },
    )
    return { kind: 'evm-xreserve', ...execution }
  }
  if (route.route.protocol === 'hyperlane' && route.sourceChain.family === 'evm') {
    if (plan.mintMode === 'private' && clients[route.destinationChain.id]) {
      if (receipt.protocol !== 'hyperlane' || receipt.protocolState.routeId !== route.route.id) {
        throw new BridgeError('Hyperlane resume receipt does not match the prepared route')
      }
      const approvals = receipt.protocolState.approvalTxIds
      if (!Array.isArray(approvals) || approvals.some(id => typeof id !== 'string' || !isHash(id))) {
        throw new BridgeError('Hyperlane checkpoint contains invalid approval transaction identifiers')
      }
      // Stale approval progress must not send funds again when the destination
      // already recognizes the encoding, even if source history is unavailable.
      const mapped = await privateClaimStatus(registry, clients, plan, receipt)
      if (mapped !== receipt) {
        await onSubmitted?.(mapped)
        return { kind: 'evm-hyperlane', approvalTxIds: [...approvals] as Hash[], receipt: mapped }
      }
    }
    // Hyperlane follows the same approval-complete boundary: the saved approval
    // is observed, while the source dispatch is newly authorized once.
    const execution = await evmHyperlane.execute(
      registry,
      requireEvmClientWithWallet(registry, clients, route.sourceChain.id, 'resume Hyperlane transfer'),
      {
        plan,
        recipientBytes32: hyperlaneRecipient(registry, plan),
        resume: receipt,
        pollingIntervalMs: params.pollingIntervalMs,
        confirmationTimeoutMs: params.confirmationTimeoutMs,
        onSubmitted,
      },
    )
    return { kind: 'evm-hyperlane', ...execution }
  }
  throw new BridgeError('Source resumption is not implemented for this bridge route')
}
