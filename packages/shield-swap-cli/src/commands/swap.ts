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
import { SwapOutputNotFinalizedError, parseUnits, formatXstockShares, type PreparedXstockAmount } from '@provablehq/shield-swap-sdk'
import { loadXstocks } from '../xstocks.js'
import { planQuotedSwap } from '../quoted-swap.js'
import { loadSession, formatAmount } from '../session.js'
import { flags, step, done, warn, output, confirmed, run, fail, basisPoints } from '../shared.js'

const USAGE = `shield-swap swap — sell one token for another and claim the output

  --from <symbol|id>            token to sell            (required)
  --to <symbol|id>              token to buy             (required)
  --amount <decimal>            raw token units, e.g. 1.5 (or --amount-raw)
  --amount-shares <decimal>     displayed xStock shares; requires a configured multiplier authority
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

    const from = await client.tokenData(args.from as string)
    const xstocks = args['amount-shares'] !== undefined ? loadXstocks() : undefined
    let intent: PreparedXstockAmount | undefined
    let amountIn = args['amount-raw']
      ? BigInt(args['amount-raw'] as string)
      : args.amount !== undefined ? parseUnits(args.amount as string, from.decimals) : 0n

    // Fail before planning if the account cannot cover it: the private side is
    // what funds a swap, and record selection needs ONE record big enough.
    const balances = await client.getBalances({ tokens: [from.id] })
    const held = balances[from.id]?.private ?? 0n
    if (xstocks) {
      if (!from.underlyingProgram) throw new Error('Share input requires a canonical underlying token program')
      intent = await xstocks.prepare({ tokenKey: `${from.underlyingProgram}/0`, network, shares: args['amount-shares'] as string, spendableAtomic: held })
      if (from.decimals !== intent.context.binding.decimals) throw new Error('Token decimals conflict with the xStock binding')
      amountIn = intent.atomicAmount
    }
    if (held < amountIn) {
      throw new Error(
        `holding ${formatAmount(held, from.decimals, from.symbol)} privately, ` +
          `which is less than the ${formatAmount(amountIn, from.decimals, from.symbol)} this swap sells. ` +
          'Note a swap spends one record, not the sum of several.',
      )
    }

    step(`planning ${from.symbol} → ${args.to as string}`)
    const plan = await planQuotedSwap(client, {
      from: from.id,
      to: args.to as string,
      amountIn,
      ...(slippageBps === undefined ? {} : { slippageBps }),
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
    if (intent) planLines.unshift(['requested shares', `${intent.shares} ${from.symbol}`], ['sell (shares)', `${formatXstockShares(intent.atomicAmount, intent.context)} ${from.symbol}`])
    if (!confirmed({ execute: args.execute as boolean | undefined, network, plan: planLines })) {
      output({ network, submitted: false, shareIntent: intent, quote: plan.quote, plan: { ...plan, imports: Object.keys(plan.imports) } }, () => {})
      return
    }

    step('proving and submitting the swap — this takes a minute or two')
    const revalidateShares = async () => {
      if (!intent || !xstocks) return
      const latest = await client.getBalances({ tokens: [from.id] })
      const checked = await xstocks.revalidate(intent, latest[from.id]?.private ?? 0n)
      if (checked.status !== 'ready') throw new Error('xStock multiplier or debit changed; rebuild the quote and review the swap again')
      intent = checked.prepared
    }
    await revalidateShares()
    const handle = await client.swap({ quote: plan.quote, imports: plan.imports, ...(intent ? {
      // Proving can outlive the observation; check fresh evidence again before broadcast.
      onProgress: async (event) => { if (event.type === 'transaction-prepared') await revalidateShares() },
    } : {}) })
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
