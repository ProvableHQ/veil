import type { Client } from '@provablehq/veil-core'
import { parseUnits, type ShieldSwapActions, type SwapPlan, type SwapQuote, type XstockShares } from '@provablehq/shield-swap-sdk'
import { planSwapQuote } from './quoted-swap.js'
import { formatAmount } from './session.js'
import { requireXstockAuthority } from './xstocks.js'

type SwapClient = Client & Pick<ShieldSwapActions, 'quote' | 'tokenData' | 'resolveDexImports' | 'getBalances'>

/**
 * Distinguishes explicit share input from the existing raw-unit CLI inputs.
 * @property kind Selects atomic integers, decimal raw token units, or displayed shares.
 * @property value Original unrounded amount flag; parsed only for the selected unit.
 */
type SwapInputAmount = { kind: 'atomic' | 'token' | 'shares'; value: string }

/**
 * Selects a CLI swap's tokens, network, and explicit input unit.
 * @property from Source token symbol or id.
 * @property to Destination token symbol or id.
 * @property network Session network that must remain unchanged throughout preparation.
 * @property amount Original amount string and its atomic, raw token, or share unit.
 * @property slippageBps Optional whole basis points from 0 through 10000. Defaults to the SDK's 50; zero output floors are rejected.
 * @example
 * const params: PrepareCliSwapParameters = { from: 'NVDAx', to: 'USDCx', network: 'mainnet', amount: { kind: 'shares', value: '1' } }
 */
export type PrepareCliSwapParameters = {
  from: string
  to: string
  network: 'testnet' | 'mainnet'
  amount: SwapInputAmount
  slippageBps?: number
}

/**
 * Carries a raw execution plan with the share input it was sized from, when there was one.
 * @property plan Quote and imports in raw units, identical for both input paths.
 * @property share Original shares and the multiplier that sized the debit; present only for
 *   explicit share input. The SDK re-checks that multiplier when the quote is swapped.
 * @example
 * const prepared = await prepareCliSwap(client, { from: 'NVDAx', to: 'USDCx', network: 'mainnet', amount: { kind: 'shares', value: '1' } })
 */
export type PreparedCliSwap = { plan: SwapPlan & { quote: SwapQuote }; share?: XstockShares }

/**
 * Prepares a CLI swap through the SDK quote path for its input unit.
 * Reads balances, quote metadata, and imports; explicit shares also read a signing-grade
 * multiplier, which commits source evidence. Does not prove, submit, or request a wallet transaction.
 * @param client Configured DEX client for the explicit network and source account.
 * @param params Tokens, original amount and unit, explicit network, and optional slippage.
 * @returns Raw execution plan and, for shares, the share input that sized it.
 * @throws When quoting, identity, source evidence, imports, or private spendability is invalid.
 * @example
 * const prepared = await prepareCliSwap(client, { from: 'USDCx', to: 'ETH', network: 'testnet', amount: { kind: 'token', value: '1' } })
 */
export async function prepareCliSwap(client: SwapClient, params: PrepareCliSwapParameters): Promise<PreparedCliSwap> {
  const assertNetwork = () => {
    if (client.transport.config.network !== params.network) throw new Error('CLI swap network changed during preparation')
  }
  assertNetwork()
  if (params.amount.kind === 'shares') requireXstockAuthority()
  const from = await client.tokenData(params.from)
  const held = (await client.getBalances({ tokens: [from.id] }))[from.id]?.private ?? 0n
  assertNetwork()
  // One quote path for every unit: shares are a third way to state the same raw amount.
  const amountIn = params.amount.kind === 'shares' ? { shares: params.amount.value }
    : params.amount.kind === 'atomic' ? BigInt(params.amount.value) : parseUnits(params.amount.value, from.decimals)
  // Fail a raw amount before quoting; a share amount is only known once the quote sizes it.
  if (typeof amountIn === 'bigint') assertHeld(held, amountIn, from)
  const quote = await client.quote({ from: from.id, to: params.to, amountIn, slippageBps: params.slippageBps })
  assertHeld(held, quote.amountIn, from)
  const plan = await planSwapQuote(client, quote)
  assertNetwork()
  return { plan, ...(quote.xstockShares ? { share: quote.xstockShares } : {}) }
}

/**
 * Re-reads the private balance and rejects a swap it can no longer fund.
 * Records move quickly: another swap or process can spend the input between preparation and
 * proving, or while the proof is built. Call immediately before proving and again at the
 * `transaction-prepared` checkpoint. Scans records; does not sign, prove, or submit.
 * @param client Configured DEX client for the source account.
 * @param from Token being sold; its id selects the balance and its decimals and symbol format the error.
 * @param amountIn Raw atomic debit as a bigint (u128) the swap will spend.
 * @returns Resolves when the private balance still covers the debit.
 * @throws When the private balance is below the debit.
 * @example
 * await assertStillHeld(client, plan.from, plan.amountIn)
 */
export async function assertStillHeld(
  client: Pick<ShieldSwapActions, 'getBalances'>, from: { id: string; decimals: number; symbol: string }, amountIn: bigint,
): Promise<void> {
  assertHeld((await client.getBalances({ tokens: [from.id] }))[from.id]?.private ?? 0n, amountIn, from)
}

/** Rejects a swap the account's private balance cannot fund. */
function assertHeld(held: bigint, amountIn: bigint, from: { decimals: number; symbol: string }): void {
  if (held < amountIn) {
    throw new Error(
      `holding ${formatAmount(held, from.decimals, from.symbol)} privately, ` +
      `which is less than the ${formatAmount(amountIn, from.decimals, from.symbol)} this swap sells. ` +
      'Note a swap spends one record, not the sum of several.',
    )
  }
}
