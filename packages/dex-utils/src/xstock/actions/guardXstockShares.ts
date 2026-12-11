import type { ProvingProgressHandler } from '@provablehq/veil-core'
import type { XstockMultiplier } from '../types.js'
import { confirmXstockShares, type ConfirmXstockSharesParameters } from './confirmXstockShares.js'
import type { XstockActionClient } from './internal.js'

/**
 * Names a share-sized amount to guard across proving and broadcast.
 * Extends the confirmXstockShares parameters.
 * @property onProgress The caller's own progress handler. Defaults to none. It runs after each
 *   confirmation, so it never observes a prepared transaction that was vetoed.
 * @property check Host identity check run against every fresh reading before it is accepted,
 *   for example that the reading still names the host's token. Defaults to none. Throw to veto.
 * @example
 * const params: GuardXstockSharesParameters = { shares: '1', multiplier, amount: 80000000n, onProgress }
 */
export type GuardXstockSharesParameters = ConfirmXstockSharesParameters & {
  onProgress?: ProvingProgressHandler | undefined
  check?: ((latest: XstockMultiplier) => void | Promise<void>) | undefined
}

/**
 * Confirms a share-sized amount now and builds a progress handler that confirms it again
 * before broadcast.
 * Suited to an action that proves a transaction from a share-sized amount: await this before
 * any wallet interaction, then pass the returned handler as the write's `onProgress`. Core
 * awaits the `transaction-prepared` event before a local account broadcasts, so a throw there
 * stops the send. A wallet account that proves and broadcasts in one step gets the first
 * confirmation only. Each confirmation contacts the authority and commits evidence.
 * @param client Client whose transport names the Aleo network; extended with xstockActions or
 *   paired with `params.xstock`.
 * @param params The share input, the amount it sized, and the caller's progress handler.
 * @returns A progress handler that re-confirms at `transaction-prepared`, then forwards every
 *   event to `params.onProgress`.
 * @throws XstockMultiplierChangedError or XstockReadError from the first confirmation; the
 *   returned handler throws the same at `transaction-prepared`.
 * @example
 * const onProgress = await guardXstockShares(client, { shares, multiplier, amount, onProgress: params.onProgress })
 * await writeContract(client, { ...request, onProgress })
 */
export async function guardXstockShares(client: XstockActionClient, params: GuardXstockSharesParameters): Promise<ProvingProgressHandler> {
  // Snapshot caller-owned input; the reviewed reading advances so each check keeps the slot floor.
  const { onProgress, check, ...subject } = params
  let reviewed = subject.multiplier
  const confirm = async () => {
    const latest = await confirmXstockShares(client, { ...subject, multiplier: reviewed })
    await check?.(latest)
    reviewed = latest
  }
  await confirm()
  return async (event) => {
    if (event.type === 'transaction-prepared') await confirm()
    await onProgress?.(event)
  }
}
