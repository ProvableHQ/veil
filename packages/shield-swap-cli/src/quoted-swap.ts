import type { QuoteParameters, ShieldSwapActions, SwapPlan, SwapQuote } from '@provablehq/shield-swap-sdk'

/**
 * Prepares an executable quote while preserving the CLI's existing plan output.
 * Fetches imports once for both swap submission and the later claim.
 * @param client Configured DEX actions supplying quote, metadata and program reads.
 * @param params Tokens, raw input amount and optional slippage/deployment overrides.
 * @returns The legacy display plan plus the exact quote used for submission.
 * @throws When quoting, token resolution or program retrieval fails.
 * @example
 * const plan = await planQuotedSwap(client, { from: 'USDCx', to: 'ETH', amountIn: 1000000n })
 */
export async function planQuotedSwap(
  client: Pick<ShieldSwapActions, 'quote' | 'tokenData' | 'resolveDexImports'>,
  params: QuoteParameters,
): Promise<SwapPlan & { quote: SwapQuote }> {
  return planSwapQuote(client, await client.quote(params))
}

/**
 * Resolves execution imports for an already prepared raw or share-based quote.
 * Reads token metadata and program sources without fetching a second route or submitting a transaction.
 * @param client DEX token metadata and program-source actions for the quote's network.
 * @param quote Accepted quote whose route and raw amounts remain unchanged.
 * @returns Display plan and imports carrying the exact supplied quote.
 * @throws When token metadata or program imports cannot be retrieved.
 * @example
 * const plan = await planSwapQuote(client, offer)
 */
export async function planSwapQuote(
  client: Pick<ShieldSwapActions, 'tokenData' | 'resolveDexImports'>,
  quote: SwapQuote,
): Promise<SwapPlan & { quote: SwapQuote }> {
  const ids = new Set(quote.hops.flatMap((hop) => [hop.tokenInId, hop.tokenOutId]))
  const tokens = await Promise.all([...ids].map((id) => client.tokenData(id)))
  const imports = await client.resolveDexImports({
    tokenPrograms: tokens.flatMap((token) => token.ammTokenProgram ? [token.ammTokenProgram] : []),
    program: quote.program,
  })
  return {
    from: quote.from, to: quote.to, amountIn: quote.amountIn,
    expectedOut: quote.expectedOut, minOut: quote.minOut, slippageBps: quote.slippageBps,
    poolKeys: quote.hops.map((hop) => hop.poolKey), multiHop: quote.hops.length > 1,
    imports, quote,
  }
}
