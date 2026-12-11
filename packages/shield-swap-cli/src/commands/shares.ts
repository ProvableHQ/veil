import { formatXstockShares, formatUnits, getXstockTokenContext, parseXstockShares } from '@provablehq/shield-swap-sdk'
import { loadSession } from '../session.js'
import { loadXstocks } from '../xstocks.js'
import { flags, output, run, fail } from '../shared.js'

const USAGE = `shield-swap shares — explicitly convert between xStock shares and raw units

  --token <symbol|id>          required xStock token
  --shares <decimal>           convert shares to atomic units at the current multiplier
  --raw <integer>              display this atomic quantity as shares (instead of --shares)
  --network <testnet|mainnet>   default testnet
  --json                      include the exact observation and atomic amount

Requires SHIELD_SWAP_XSTOCK_API_URL and Node 22.13+. Reads metadata only; checks no balance and submits nothing.
Existing amount flags in trading and liquidity commands remain raw token units.`

/**
 * Runs explicit share conversion for swap, liquidity, and inventory inputs.
 * Converts at the current multiplier without checking any balance; this conversion is not a
 * signing authorization, and swaps re-derive their own debit from the share input.
 * @param argv Arguments following the shares subcommand.
 * @returns Resolves after printing shares, atomic units, and raw token units.
 * @throws When flags, authoritative metadata, or source storage are invalid.
 * @example
 * await main(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
 */
export async function main(argv: string[]): Promise<void> {
  const args = flags({ token: { type: 'string' }, shares: { type: 'string' }, raw: { type: 'string' } }, USAGE, argv)
  if (!args.token || [args.shares, args.raw].filter((value) => value !== undefined).length !== 1) fail(USAGE)
  // Reject a malformed raw amount before loading the session or contacting the authority.
  if (args.raw !== undefined && !/^\d+$/.test(args.raw as string)) fail('--raw requires an unsigned integer')
  await run(async () => {
    const xstocks = loadXstocks()
    try {
      const { client, network } = await loadSession({ network: args.network as string | undefined })
      const token = await client.tokenData(args.token as string)
      const context = await getXstockTokenContext({ token, xstocks, network })
      // Conversion only: no balance check, since the result may size a public or liquidity amount.
      const atomic = args.shares !== undefined ? parseXstockShares(args.shares as string, context) : BigInt(args.raw as string)
      output({ network, token: token.id, shares: formatXstockShares(atomic, context), atomic,
        rawTokenUnits: formatUnits(atomic, token.decimals), context }, (data) => {
        console.log(`${data.shares} ${token.symbol} shares`)
        console.log(`${data.rawTokenUnits} raw token units (${data.atomic} atomic units)`)
      })
    } finally {
      await xstocks.close()
    }
  })
}
