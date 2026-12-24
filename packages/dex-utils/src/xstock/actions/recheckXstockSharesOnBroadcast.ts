import type { ProvingProgressHandler } from '@provablehq/veil-core'
import type { XstockMultiplier } from '../types.js'
import { assertXstockMultiplierIsCurrent, type AssertXstockMultiplierIsCurrentParameters } from './assertXstockMultiplierIsCurrent.js'
import type { XstockActionClient } from './internal.js'

/**
 * Names a share-sized amount to check before proving and again before broadcast.
 * Extends the assertXstockMultiplierIsCurrent parameters.
 * @property onProgress The caller's own progress handler. Defaults to none. It runs after each
 *   recheck, so it never observes a prepared transaction that was vetoed. When supplied, the
 *   multiplier is confirmed once more after it returns from `transaction-prepared`, which costs
 *   one further authority request per broadcast.
 * @property check Host identity check run against every fresh reading before it is accepted,
 *   for example that the reading still names the host's token. Defaults to none. Throw to veto.
 * @example
 * const params: RecheckXstockSharesOnBroadcastParameters = { shares: '1', multiplier, amount: 80000000n, onProgress }
 */
export type RecheckXstockSharesOnBroadcastParameters = AssertXstockMultiplierIsCurrentParameters & {
  onProgress?: ProvingProgressHandler | undefined
  check?: ((latest: XstockMultiplier) => void | Promise<void>) | undefined
}

/**
 * Checks a share-sized amount's multiplier now and returns a progress handler that rechecks
 * it before broadcast.
 * Suited to an action that proves a transaction from a share-sized amount: await this before
 * any wallet interaction, then pass the returned handler as the write's `onProgress`. Core
 * awaits the `transaction-prepared` event before a local account broadcasts, so a throw there
 * stops the send. A wallet account that proves and broadcasts in one step gets the first
 * check only. Each check contacts the authority and commits evidence.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`.
 * @param params The share input, the amount it sized, and the caller's progress handler.
 * @returns A progress handler that rechecks at `transaction-prepared`, forwards every event to
 *   `params.onProgress`, and rechecks again after that handler returns from `transaction-prepared`.
 * @throws XstockMultiplierChangedError or XstockReadError from the first check; the
 *   returned handler throws the same at `transaction-prepared`.
 * @example
 * const onProgress = await recheckXstockSharesOnBroadcast(client, { shares, multiplier, amount, onProgress: params.onProgress })
 * await writeContract(client, { ...request, onProgress })
 */
export async function recheckXstockSharesOnBroadcast(client: XstockActionClient, params: RecheckXstockSharesOnBroadcastParameters): Promise<ProvingProgressHandler> {
  // Snapshot caller-owned input; the reviewed reading advances so each check keeps the slot floor.
  const { onProgress, check, ...subject } = params
  let reviewed = subject.multiplier
  const confirm = async () => {
    const latest = await assertXstockMultiplierIsCurrent(client, { ...subject, multiplier: reviewed })
    await check?.(latest)
    reviewed = latest
  }
  await confirm()
  return async (event) => {
    if (event.type === 'transaction-prepared') await confirm()
    if (!onProgress) return
    await onProgress(event)
    // The caller's handler may wait on a review or a balance scan, so confirm once more after
    // that wait. A host may still run its own checkpoint between this handler and the broadcast.
    if (event.type === 'transaction-prepared') await confirm()
  }
}
