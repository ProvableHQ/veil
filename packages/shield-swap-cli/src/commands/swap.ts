/**
 * Swap — sell one token for another, single hop or routed, then claim.
 *
 * A private swap is two transactions: the request, then a claim that turns the
 * output into records the account holds. This does both, because leaving the
 * claim for later is how proceeds get forgotten.
 *
 * `quote` takes the route and output estimate from the API. Execution checks
 * every route pool on chain and preserves the displayed minimum output.
 * The blinded identity is reserved and recorded automatically — nothing to track.
 *
 * SPENDS REAL FUNDS with --execute. Without it, prints the plan and stops.
 *
 * Usage:
 *   shield-swap swap --from USDCx --to ETH --amount 1.5
 *   shield-swap swap --from USDCx --to ETH --amount 1.5 --execute
 *   shield-swap swap --from USDCx --to ALEO --amount 1.5 --slippage 100 --execute
 *   shield-swap swap --network mainnet --from USDCx --to ETH --amount 5 --execute
 *   shield-swap swap --from USDCx --to ETH --amount-raw 1500000 --execute
 *   shield-swap swap --from USDCx --to ETH --amount 1.5 --no-claim --execute
 */
import { SwapOutputNotFinalizedError, formatXstockShares } from '@provablehq/shield-swap-sdk'
import { assertStillHeld, prepareCliSwap } from '../prepare-swap.js'
import { loadSession, formatAmount } from '../session.js'
import { flags, step, done, warn, output, confirmed, run, fail, basisPoints } from '../shared.js'

const USAGE = `shield-swap swap — sell one token for another and claim the output

  --from <symbol|id>            token to sell            (required)
  --to <symbol|id>              token to buy             (required)
  --amount <decimal>            raw token units, e.g. 1.5 (or --amount-raw)
  --amount-shares <decimal>     displayed xStock shares; requires authority config and Node 22.13+
  --amount-raw <integer>        raw base units
  --slippage <bps>              default 50 (0.5%)
  --no-claim                    submit the swap, leave the output for shield-swap history
  --network <testnet|mainnet>   default testnet
  --execute                     actually submit
  --json                        machine-readable output`

/**
 * Runs the `swap` subcommand.
 *
 * Missing or incompatible flags exit with a nonzero status before command execution.
 * @param argv Arguments after the subcommand name, as the dispatcher supplies them.
 * @returns Resolves after printing the result or reporting a command failure.
 * @example
 * await main(['--from', 'NVDAx', '--to', 'USDCx', '--amount-shares', '1', '--network', 'mainnet', '--json'])
 */
export async function main(argv: string[]): Promise<void> {
  const args = flags(
    {
      from: { type: 'string' },
      to: { type: 'string' },
      amount: { type: 'string' },
      'amount-raw': { type: 'string' },
      'amount-shares': { type: 'string' },
      slippage: { type: 'string' },
      'no-claim': { type: 'boolean' },
    },
    USAGE,
    argv,
  )

  if (!args.from || !args.to) fail(`--from and --to are required.\n\n${USAGE}`)
  if (args['amount-shares'] !== undefined && (args.amount !== undefined || args['amount-raw'] !== undefined)) fail('--amount-shares cannot be combined with --amount or --amount-raw')
  if (!args.amount && !args['amount-raw'] && !args['amount-shares']) fail(`--amount, --amount-raw, or --amount-shares is required.\n\n${USAGE}`)

  // Validated before the session is built, so a bad flag costs no network calls.
  const slippageBps = basisPoints(args.slippage as string | undefined, '--slippage')

  await run(async () => {
    const { client, network } = await loadSession({ network: args.network as string | undefined })
    done(`session on ${network}`)

    const amount = args['amount-shares'] !== undefined
      ? { kind: 'shares' as const, value: args['amount-shares'] as string }
      : args['amount-raw']
        ? { kind: 'atomic' as const, value: args['amount-raw'] as string }
        : { kind: 'token' as const, value: args.amount as string }
    step(`planning ${args.from as string} → ${args.to as string}`)
    const { plan, share } = await prepareCliSwap(client, {
      from: args.from as string, to: args.to as string, network, amount,
      slippageBps,
    })
    done(`${plan.multiHop ? `${plan.poolKeys.length}-hop route` : 'direct pool'} found`)

    const planLines: Array<readonly [string, string]> = [
      ['sell (raw token units)', formatAmount(plan.amountIn, plan.from.decimals, plan.from.symbol)],
      [
        'buy',
        plan.expectedOut > 0n
          ? formatAmount(plan.expectedOut, plan.to.decimals, plan.to.symbol)
          : `${plan.to.symbol} (no quote available)`,
      ],
      [
        'floor',
        plan.minOut > 0n
          ? formatAmount(plan.minOut, plan.to.decimals, plan.to.symbol)
          : 'none — an unquoted swap accepts any fill',
      ],
      ['route', plan.poolKeys.join(' → ')],
      ['claim', args['no-claim'] ? 'no, left for `shield-swap history`' : 'yes, in this run'],
    ]
    if (share) planLines.unshift(['requested shares', `${share.shares} ${plan.from.symbol}`],
      ['sell (shares)', `${formatXstockShares(plan.amountIn, share.multiplier)} ${plan.from.symbol}`])
    if (!confirmed({ execute: args.execute as boolean | undefined, network, plan: planLines })) {
      output({ network, submitted: false, shareIntent: share, quote: plan.quote, plan: { ...plan, imports: Object.keys(plan.imports) } }, () => {})
      return
    }

    step('proving and submitting the swap — this takes a minute or two')
    // A share quote carries its multiplier; the SDK re-checks it before proving and before
    // broadcast, and refuses with XstockMultiplierChangedError if the factor or debit moved.
    // Records move quickly, so a share swap also re-reads the private balance at both points:
    // here, and at the prepared checkpoint, which runs after the multiplier check and before any send.
    if (share) await assertStillHeld(client, plan.from, plan.amountIn)
    const handle = await client.swap({ quote: plan.quote, imports: plan.imports,
      ...(share ? { onProgress: async (event) => {
        if (event.type === 'transaction-prepared') await assertStillHeld(client, plan.from, plan.amountIn)
      } } : {}),
    })
    done(`swap landed: tx ${handle.transactionId}, swapId ${handle.swapId}`)

    let claim: { transactionId: string; amountOut: bigint } | undefined
    if (!args['no-claim']) {
      // The output becomes claimable a few blocks after the swap finalizes, so the
      // first attempts failing is the normal path rather than an error.
      for (let attempt = 0; attempt < 20 && !claim; attempt++) {
        try {
          step(`claiming the output (attempt ${attempt + 1})`)
          claim = await client.claimSwapOutput({ handle })
        } catch (error) {
          if (!(error instanceof SwapOutputNotFinalizedError)) throw error
          await new Promise((resolve) => setTimeout(resolve, 15_000))
        }
      }
      if (claim) done(`claimed ${formatAmount(claim.amountOut, plan.to.decimals, plan.to.symbol)} (tx ${claim.transactionId})`)
      else warn('the output has not finalized yet — claim it later with `shield-swap history --claim --execute`')
    }

    output(
      {
        network,
        submitted: true,
        swapId: handle.swapId,
        transactionId: handle.transactionId,
        sold: plan.amountIn,
        bought: claim?.amountOut ?? null,
        claimTransactionId: claim?.transactionId ?? null,
      },
      (data) => {
        // Raw base units stay in the JSON, where a caller needs them exact; a
        // person reading `200000000000000 ETH` has to count 18 digits to learn it
        // was 0.0002, so the human lines carry the token's decimals.
        console.log(`\n${formatAmount(data.sold, plan.from.decimals, plan.from.symbol)} sold.`)
        if (data.bought !== null) {
          console.log(`${formatAmount(data.bought, plan.to.decimals, plan.to.symbol)} received.`)
        } else console.log(`Output not claimed yet — swapId ${data.swapId}`)
      },
    )
  })
}
