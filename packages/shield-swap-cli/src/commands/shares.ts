import { formatXstockShares, formatUnits, parseXstockShares } from '@provablehq/shield-swap-sdk'
import { loadSession } from '../session.js'
import { requireXstockAuthority } from '../xstocks.js'
import { flags, output, run, fail } from '../shared.js'

const USAGE = `shield-swap shares — explicitly convert between xStock shares and raw units

  --token <symbol|id>          required xStock token
  --shares <decimal>           prepare a share debit against the account's private balance
  --raw <integer>              display this atomic quantity as shares (instead of --shares)
  --network <testnet|mainnet>   default testnet
  --json                      include the exact multiplier reading and raw debit

Requires SHIELD_SWAP_XSTOCK_API_URL and Node 22.13+. Reads metadata and balances; submits nothing.
Existing amount flags in trading and liquidity commands remain raw token units.`

/**
 * Runs explicit share conversion for swap, liquidity, and inventory inputs.
 * Prints the conversion for review; this conversion is not a signing authorization.
 * @param argv Arguments following the shares subcommand.
 * @returns Resolves after printing shares, atomic units, and raw token units.
 * @throws When flags, authoritative metadata, source storage, or spendability are invalid.
 * @example
 * await main(['--token', 'NVDAx', '--shares', '1', '--network', 'mainnet', '--json'])
 */
export async function main(argv: string[]): Promise<void> {
  const args = flags({ token: { type: 'string' }, shares: { type: 'string' }, raw: { type: 'string' } }, USAGE, argv)
  if (!args.token || [args.shares, args.raw].filter((value) => value !== undefined).length !== 1) fail(USAGE)
  await run(async () => {
    requireXstockAuthority()
    const { client, network } = await loadSession({ network: args.network as string | undefined })
    const token = await client.tokenData(args.token as string)
    if (args.raw !== undefined && !/^\d+$/.test(args.raw as string)) throw new Error('--raw requires an unsigned integer')
    // A share debit sizes a transaction, so it needs a signing-grade reading; display does not.
    const multiplier = await client.getXstockShareMultiplier({ token: token.id, forSigning: args.shares !== undefined })
    const atomic = args.shares !== undefined ? parseXstockShares(args.shares as string, multiplier) : BigInt(args.raw as string)
    if (args.shares !== undefined) {
      const held = (await client.getBalances({ tokens: [token.id] }))[token.id]?.private ?? 0n
      if (atomic > held) throw new Error('Insufficient spendable atomic balance')
    }
    output({ network, token: token.id, shares: formatXstockShares(atomic, multiplier), atomic,
      rawTokenUnits: formatUnits(atomic, token.decimals),
      ...(args.shares !== undefined ? { requestedShares: args.shares as string } : {}), multiplier }, (data) => {
      console.log(`${data.shares} ${token.symbol} shares`)
      console.log(`${data.rawTokenUnits} raw token units (${data.atomic} atomic units)`)
    })
  })
}
