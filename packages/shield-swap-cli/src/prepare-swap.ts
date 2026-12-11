import type { Client, ProvingProgressHandler } from '@provablehq/veil-core'
import { getXstockTokenKey, parseUnits, quoteShares, type PreparedXstockAmount, type ShieldSwapActions, type SwapPlan, type SwapQuote, type XstockClient } from '@provablehq/shield-swap-sdk'
import { planQuotedSwap, planSwapQuote } from './quoted-swap.js'
import { formatAmount } from './session.js'
import { loadXstocks } from './xstocks.js'

type SwapClient = Client & Pick<ShieldSwapActions, 'quote' | 'tokenData' | 'resolveDexImports' | 'getBalances'>

/**
 * Distinguishes explicit share input from the existing raw-unit CLI inputs.
 * @property kind Selects atomic integers, decimal raw token units, or displayed shares.
 * @property value Original unrounded amount flag; parsed only for the selected unit.
 */
type SwapInputAmount = { kind: 'atomic' | 'token' | 'shares'; value: string }

/**
 * Retains a share review and its checks at both local authorization boundaries.
 * @property intent Original share intent paired with the displayed quote.
 * @property revalidate Checks fresh evidence and latest spendability before proving.
 * @property onProgress Repeats validation after proving, before transaction broadcast.
 * @property close Releases the evidence database; call it once the swap is submitted or abandoned.
 */
type ShareSwapReview = {
  intent: PreparedXstockAmount
  revalidate(): Promise<void>
  onProgress: ProvingProgressHandler
  close(): Promise<void>
}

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
 * Carries a raw execution plan with an optional explicit share review.
 * @property plan Quote and imports in raw units, identical for both input paths.
 * @property share Review present only for explicit share input; absent for existing raw inputs.
 * @example
 * const prepared = await prepareCliSwap(client, { from: 'NVDAx', to: 'USDCx', network: 'mainnet', amount: { kind: 'shares', value: '1' } })
 */
export type PreparedCliSwap = { plan: SwapPlan & { quote: SwapQuote }; share?: ShareSwapReview }

/**
 * Prepares a CLI swap through the canonical SDK quote path for its input unit.
 * Reads balances, quote metadata, and imports; explicit shares also commit source evidence.
 * Does not prove, submit, or request a wallet transaction.
 * @param client Configured DEX client for the explicit network and source account.
 * @param params Tokens, original amount and unit, explicit network, and optional slippage.
 * @returns Raw execution plan and, for shares, the retained review and revalidation hooks.
 * @throws When quoting, identity, source evidence, imports, or private spendability is invalid.
 * @example
 * const prepared = await prepareCliSwap(client, { from: 'USDCx', to: 'ETH', network: 'testnet', amount: { kind: 'token', value: '1' } })
 */
export async function prepareCliSwap(client: SwapClient, params: PrepareCliSwapParameters): Promise<PreparedCliSwap> {
  const assertNetwork = () => {
    if (client.transport.config.network !== params.network) throw new Error('CLI swap network changed during preparation')
  }
  assertNetwork()
  const from = await client.tokenData(params.from)
  const held = (await client.getBalances({ tokens: [from.id] }))[from.id]?.private ?? 0n
  assertNetwork()
  if (params.amount.kind === 'shares') {
    const xstocks = loadXstocks()
    try {
      const prepared = await quoteShares(client, {
        from: from.id, to: params.to, xstocks, tokenKey: getXstockTokenKey(from),
        shares: params.amount.value, spendableAtomic: held, slippageBps: params.slippageBps,
      })
      const plan = await planSwapQuote(client, prepared.quote)
      assertNetwork()
      return {
        plan,
        share: { ...reviewShares(client, xstocks, from.id, prepared.intent), close: () => xstocks.close() },
      }
    } catch (error) {
      // The caller never receives the review, so release the evidence database here.
      await xstocks.close()
      throw error
    }
  }
  const amountIn = params.amount.kind === 'atomic' ? BigInt(params.amount.value) : parseUnits(params.amount.value, from.decimals)
  if (held < amountIn) {
    throw new Error(
      `holding ${formatAmount(held, from.decimals, from.symbol)} privately, ` +
      `which is less than the ${formatAmount(amountIn, from.decimals, from.symbol)} this swap sells. ` +
      'Note a swap spends one record, not the sum of several.',
    )
  }
  const plan = await planQuotedSwap(client, { from: from.id, to: params.to, amountIn, slippageBps: params.slippageBps })
  assertNetwork()
  return { plan }
}

/** Keeps the latest reviewed slot floor while preserving the original quote and share input. */
function reviewShares(client: Pick<ShieldSwapActions, 'getBalances'>, xstocks: XstockClient, tokenId: string, intent: PreparedXstockAmount): Omit<ShareSwapReview, 'close'> {
  let reviewed = intent
  const revalidate = async () => {
    const latest = (await client.getBalances({ tokens: [tokenId] }))[tokenId]?.private ?? 0n
    const checked = await xstocks.revalidate(reviewed, latest)
    if (checked.status !== 'ready') throw new Error('xStock multiplier or debit changed; rebuild the quote and review the swap again')
    reviewed = checked.prepared
  }
  return { intent, revalidate, onProgress: async event => {
    if (event.type === 'transaction-prepared') await revalidate()
  } }
}
