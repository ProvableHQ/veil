import type { Client } from '@provablehq/veil-core'
import type { XstockClient, PreparedXstockAmount } from '@provablehq/veil-xstock'
import { quote, type QuoteParameters, type SwapQuote } from './quote.js'
import { tokenData } from '../../utils/tokens.js'

/**
 * Describes an explicit xStock share quote without changing the raw quote API.
 * @property from Input token symbol or id; its underlying program must match tokenKey.
 * @property to Output token symbol or id.
 * @property slippageBps Whole basis points from 0 through 10000. Defaults to 50; a zero output floor is rejected.
 * @property program Optional AMM program; defaults to the normal quote deployment.
 * @property api Optional DEX API; defaults to the decorated client's API. Required on a bare client.
 * @property xstocks Trusted multiplier reader backed by shared durable source evidence.
 * @property tokenKey Canonical Aleo token key from the multiplier registry; wrapper transitions support token index zero.
 * @property shares Positive decimal share input of at most 1024 characters; rounded down only at atomic conversion.
 * @property spendableAtomic Source account's nonnegative bigint raw atomic balance.
 * @example
 * const params: QuoteSharesParameters = { xstocks, tokenKey: 'shield_arc22_nvdax.aleo/0', from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic: 100000000n }
 */
export type QuoteSharesParameters = Omit<QuoteParameters, 'amountIn'> & {
  xstocks: XstockClient
  tokenKey: string
  shares: string
  spendableAtomic: bigint
}

/**
 * Quotes displayed xStock shares using a fresh identity-bound multiplier exactly once.
 * All DEX API and contract amounts remain raw. Retain and revalidate the returned intent
 * before authorization; any factor or debit change requires a new quote and review.
 * Reads metadata and a DEX route; does not sign, prove, or submit a transaction.
 * @param client Aleo client with an explicit transport network and optional DEX API.
 * @param params Share input, source spendability, and ordinary quote configuration.
 * @returns Raw swap quote and the separate share review intent.
 * @throws When identity, decimals, spendability, fresh evidence, or the quote is invalid.
 * @example
 * const { quote: offer, intent } = await quoteShares(client, { api, xstocks, tokenKey: 'shield_arc22_nvdax.aleo/0', from: 'NVDAx', to: 'USDCx', shares: '1', spendableAtomic })
 */
export async function quoteShares(client: Client, params: QuoteSharesParameters): Promise<{ quote: SwapQuote; intent: PreparedXstockAmount }> {
  params = { ...params }
  const network = client.transport.config.network
  if (network !== 'mainnet' && network !== 'testnet') throw new Error('xStock shares require an explicit Aleo network')
  const api = params.api ?? (client as Client & { api?: QuoteParameters['api'] }).api
  if (!api) throw new Error('quoteShares requires a DEX API client')
  const from = await tokenData(api, params.from)
  if (params.tokenKey !== `${from.underlyingProgram}/0`) throw new Error('Input token does not match the canonical xStock token key')
  const intent = await params.xstocks.prepare({ tokenKey: params.tokenKey, network: network === 'mainnet' ? 'mainnet' : 'testnet', shares: params.shares, spendableAtomic: params.spendableAtomic })
  if (from.decimals !== intent.context.binding.decimals) throw new Error('Input token decimals do not match the xStock binding')
  const offer = await quote(client, { ...params, from: from.id, api, amountIn: intent.atomicAmount })
  return { quote: offer, intent }
}
