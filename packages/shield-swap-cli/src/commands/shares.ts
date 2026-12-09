import { formatXstockShares, formatUnits } from '@provablehq/shield-swap-sdk'
import { loadSession } from '../session.js'
import { loadXstocks } from '../xstocks.js'
import { flags, output, run, fail } from '../shared.js'

const USAGE = `shield-swap shares — explicitly convert between xStock shares and raw units

  --token <symbol|id>          required xStock token
  --shares <decimal>           prepare a share debit against the account's private balance
  --raw <integer>              display this atomic quantity as shares (instead of --shares)
  --network <testnet|mainnet>   default testnet
  --json                      include the exact observation and raw debit

Requires SHIELD_SWAP_XSTOCK_API_URL. Reads metadata and balances; submits nothing.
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
  await run(async () => {
    const { client, network } = await loadSession({ network: args.network as string | undefined })
    const token = await client.tokenData(args.token as string)
    if (!token.underlyingProgram) throw new Error('Share conversion requires the canonical underlying token program')
    const xstocks = loadXstocks()
    const tokenKey = `${token.underlyingProgram}/0`
    const intent = args.shares !== undefined ? await xstocks.prepare({ tokenKey, network, shares: args.shares as string,
      spendableAtomic: (await client.getBalances({ tokens: [token.id] }))[token.id]?.private ?? 0n }) : undefined
    const context = intent?.context ?? await xstocks.display(tokenKey, network)
    if (context.binding.decimals !== token.decimals) throw new Error('Token decimals conflict with the xStock binding')
    if (args.raw !== undefined && !/^\d+$/.test(args.raw as string)) throw new Error('--raw requires an unsigned integer')
    const atomic = intent?.atomicAmount ?? BigInt(args.raw as string)
    output({ network, token: token.id, shares: formatXstockShares(atomic, context), atomic,
      rawTokenUnits: formatUnits(atomic, token.decimals), intent, context }, (data) => {
      console.log(`${data.shares} ${token.symbol} shares`)
      console.log(`${data.rawTokenUnits} raw token units (${data.atomic} atomic units)`)
    })
  })
}
