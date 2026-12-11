/**
 * Balances — what the account holds, private and public, per token.
 *
 * The private side is what funds trades: swaps and mints spend private records,
 * and a freshly funded account shows zero public balance because the faucet
 * delivers records. Both sides come from `getBalances`, which reconciles the
 * token registry against the record scanner and the API.
 *
 * Reads only. Spends nothing.
 *
 * Usage:
 *   shield-swap balances                     # testnet
 *   shield-swap balances --network mainnet
 *   shield-swap balances --token USDCx       # one token
 *   shield-swap balances --all               # include zero balances
 *   shield-swap balances --json
 */
import { formatXstockShares, getXstockTokenContext } from '@provablehq/shield-swap-sdk'
import { loadXstocks } from '../xstocks.js'
import { loadSession, formatAmount } from '../session.js'
import { flags, step, done, output, run, table, fail } from '../shared.js'
import { dim, green, greenBright, greenDim } from '../color.js'

const USAGE = `shield-swap balances — private and public holdings per token

  --network <testnet|mainnet>   default testnet
  --token <symbol|id>           only this token
  --all                         include tokens with a zero balance
  --shares                      show xStock shares for --token; requires authority config and Node 22.13+
  --json                        machine-readable output`

/**
 * Runs the `balances` subcommand.
 *
 * Missing or incompatible flags exit with a nonzero status before command execution.
 * @param argv Arguments after the subcommand name, as the dispatcher supplies them.
 * @returns Resolves after printing the result or reporting a command failure.
 * @example
 * await main(['--token', 'NVDAx', '--shares', '--network', 'mainnet', '--json'])
 */
export async function main(argv: string[]): Promise<void> {
  const args = flags({ token: { type: 'string' }, all: { type: 'boolean' }, shares: { type: 'boolean' } }, USAGE, argv)

  if (args.shares && !args.token) fail('--shares requires --token to select an authoritative xStock identity')
  await run(async () => {
    // Fail on missing share configuration before loading the session or scanning records.
    const xstocks = args.shares ? loadXstocks() : undefined
    try { await printBalances(args, xstocks) } finally { await xstocks?.close() }
  })
}

/** Reads balances and prints them, in shares when an xStock reader is supplied. */
async function printBalances(args: Record<string, unknown>, xstocks: ReturnType<typeof loadXstocks> | undefined): Promise<void> {
  const { client, account, network } = await loadSession({ network: args.network as string | undefined })
  done(`session on ${network} for ${account.address}`)

  const only = args.token ? await client.tokenData(args.token as string) : undefined
  // Check the xStock binding before the slow record scan, so an unsupported token fails fast.
  // The context is read again after the scan, because its observation can expire meanwhile.
  if (xstocks && only) await getXstockTokenContext({ token: only, network, xstocks })
  step('scanning records and reading public balances')
  // getBalances returns only what the account holds unless asked for specific
  // tokens, so `--all` has to name the whole registry — filtering a map that
  // never contained the zero rows would drop them silently.
  const scope = only
    ? [only.id]
    : args.all
      ? (await client.listTokens()).map((token) => token.id)
      : undefined
  const balances = await client.getBalances(scope ? { tokens: scope } : {})

  const rows = Object.entries(balances)
    .map(([id, entry]) => ({ id, ...entry }))
    .filter((row) => args.all || row.total > 0n)
    .sort((a, b) => a.symbol.localeCompare(b.symbol))

  const context = xstocks && only ? await getXstockTokenContext({ token: only, network, xstocks }) : undefined
  const tokens = rows.map((row) => ({ ...row, ...(context ? { shares: {
    private: formatXstockShares(row.private, context), public: formatXstockShares(row.public, context), total: formatXstockShares(row.total, context),
  } } : {}) }))
  output({ network, address: account.address, tokens, shareContext: context }, (data) => {
    if (!data.tokens.length) {
      console.log('\nNo balances. Fund the account (testnet: `shield-swap setup`) and try again.')
      return
    }
    // Printed as formatted, with no padding of their own. Aligning on the decimal
    // point instead would pad each integer part out to the widest one, and in a
    // left-aligned column that pad becomes a visible indent — the points would
    // line up while the numbers started at three different places.
    table(
      ['TOKEN', args.shares ? 'PRIVATE SHARES' : 'PRIVATE (RAW)', args.shares ? 'PUBLIC SHARES' : 'PUBLIC (RAW)', args.shares ? 'TOTAL SHARES' : 'TOTAL (RAW)', 'TOKEN ID'],
      // Green throughout, because every figure here is money the account holds.
      // The private side is brightest: it is the only one a swap can spend, so a
      // reader deciding whether a trade is possible wants it to stand out from a
      // public balance that has to be wrapped or transferred first.
      data.tokens.map((row) => [
        row.symbol,
        greenBright(row.shares?.private ?? formatAmount(row.private, row.decimals)),
        greenDim(row.shares?.public ?? formatAmount(row.public, row.decimals)),
        green(row.shares?.total ?? formatAmount(row.total, row.decimals)),
        dim(row.id),
      ]),
      // Left throughout: the amounts already line up on their decimal points, and
      // ragging them against the right edge of a wide header only pushed them away
      // from the token they belong to.
      ['left', 'left', 'left', 'left', 'left'],
    )
  })
}
