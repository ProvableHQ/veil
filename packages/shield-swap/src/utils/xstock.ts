import type { PreparedXstockAmount, XstockAmountContext, XstockClient } from '@provablehq/veil-xstock'
import type { TokenInfo } from './tokens.js'

/**
 * Selects an authoritative share context for one DEX token and network.
 * @property token DEX metadata whose underlying program and decimals must match the binding.
 * @property network Explicit Aleo deployment network.
 * @property xstocks Trusted multiplier reader; preparation requires shared durable evidence storage.
 * @example
 * const params: XstockTokenParameters = { token, network: 'mainnet', xstocks }
 */
export type XstockTokenParameters = { token: TokenInfo; network: 'mainnet' | 'testnet'; xstocks: XstockClient }

/**
 * Defines an explicit share debit for one DEX token.
 * @property token DEX metadata whose underlying program and decimals must match the binding.
 * @property network Explicit Aleo deployment network.
 * @property xstocks Trusted multiplier reader backed by shared durable evidence storage.
 * @property shares Positive decimal share input, at most 1024 characters; atomic dust rounds down.
 * @property spendableAtomic Source account's nonnegative bigint atomic balance.
 * @example
 * const params: PrepareXstockTokenAmountParameters = { token, network: 'mainnet', xstocks, shares: '1', spendableAtomic: 100000000n }
 */
export type PrepareXstockTokenAmountParameters = XstockTokenParameters & { shares: string; spendableAtomic: bigint }

/**
 * Derives the canonical token-index-zero identity used by xStock wrapper transitions.
 * Reads token metadata only; does not infer xStock classification or contact a network.
 * @param token DEX metadata containing the program that holds the underlying token records.
 * @returns Canonical Aleo program/token-index identifier for authoritative binding lookup.
 * @throws When the DEX metadata omits the underlying program.
 * @example
 * const tokenKey = getXstockTokenKey(token)
 */
export function getXstockTokenKey(token: TokenInfo): string {
  if (!token.underlyingProgram) throw new Error('Share conversion requires a canonical underlying token program')
  return `${token.underlyingProgram}/0`
}

/** Rejects DEX metadata that disagrees with the authoritative token binding. */
function assertTokenBinding(token: TokenInfo, context: XstockAmountContext): void {
  if (context.binding.tokenKey !== getXstockTokenKey(token) || context.binding.decimals !== token.decimals) {
    throw new Error('Token identity or decimals conflict with the xStock binding')
  }
}

/**
 * Reads a display multiplier and verifies it against the DEX token identity and decimals.
 * Contacts the metadata authority and may persist evidence; never signs or submits a transaction.
 * @param params DEX token, explicit network, and configured multiplier reader.
 * @returns Usable display context for this exact underlying token.
 * @throws When identity, decimals, evidence, freshness, or persistence is invalid.
 * @example
 * const context = await getXstockTokenContext({ token, network: 'mainnet', xstocks })
 */
export async function getXstockTokenContext(params: XstockTokenParameters): Promise<XstockAmountContext> {
  const context = await params.xstocks.display(getXstockTokenKey(params.token), params.network)
  assertTokenBinding(params.token, context)
  return context
}

/**
 * Prepares a share debit bound to the DEX token's underlying program and decimals.
 * Contacts the metadata authority and commits fresh evidence; never signs or submits a transaction.
 * @param params DEX token, original share input, source account balance, and multiplier reader.
 * @returns Review intent retaining the original shares and their exact raw atomic debit.
 * @throws When identity, decimals, evidence, persistence, or spendability is invalid.
 * @example
 * const intent = await prepareXstockTokenAmount({ token, network: 'mainnet', xstocks, shares: '1', spendableAtomic: 100000000n })
 */
export async function prepareXstockTokenAmount(params: PrepareXstockTokenAmountParameters): Promise<PreparedXstockAmount> {
  const intent = await params.xstocks.prepare({
    tokenKey: getXstockTokenKey(params.token), network: params.network,
    shares: params.shares, spendableAtomic: params.spendableAtomic,
  })
  assertTokenBinding(params.token, intent.context)
  return intent
}
