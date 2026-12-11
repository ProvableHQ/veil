import { formatXstockShares, formatUnits, getXstockTokenContext, prepareXstockTokenAmount } from '@provablehq/shield-swap-sdk'
import { loadSession } from '../session.js'
import { loadXstocks } from '../xstocks.js'
import { flags, output, run, fail } from '../shared.js'

const USAGE = `shield-swap shares — explicitly convert between xStock shares and raw units

  --token <symbol|id>          required xStock token
  --shares <decimal>           prepare a share debit against the account's private balance
  --raw <integer>              display this atomic quantity as shares (instead of --shares)
  --network <testnet|mainnet>   default testnet
  --json                      include the exact observation and raw debit

Requires SHIELD_SWAP_XSTOCK_API_URL and Node 22.13+. Reads metadata and balances; submits nothing.
Existing amount flags in trading and liquidity commands remain raw token units.`

/**
 * Runs explicit share conversion for swap, liquidity, and inventory inputs.
 * Retains original share input for review; this conversion is not a signing authorization.
 * @param argv Arguments following the shares subcommand.
 * @returns Resolves after printing shares, atomic units, and raw token units.
 * @throws When flags, authoritative metadata, source storage, or spendability are invalid.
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
      const intent = args.shares !== undefined ? await prepareXstockTokenAmount({ token, xstocks, network, shares: args.shares as string,
        spendableAtomic: (await client.getBalances({ tokens: [token.id] }))[token.id]?.private ?? 0n }) : undefined
      const context = intent?.context ?? await getXstockTokenContext({ token, xstocks, network })
      const atomic = intent?.atomicAmount ?? BigInt(args.raw as string)
      output({ network, token: token.id, shares: formatXstockShares(atomic, context), atomic,
        rawTokenUnits: formatUnits(atomic, token.decimals), intent, context }, (data) => {
        console.log(`${data.shares} ${token.symbol} shares`)
        console.log(`${data.rawTokenUnits} raw token units (${data.atomic} atomic units)`)
      })
    } finally {
      await xstocks.close()
    }
  })
}
