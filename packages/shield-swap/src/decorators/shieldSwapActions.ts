import { rebalancePositionFromAmounts, type RebalancePositionFromAmountsParameters, type RebalancePositionFromAmountsReturnType } from '../actions/liquidity/rebalancePositionFromAmounts.js'
import { planRebalanceFromAmounts, type PlanRebalanceFromAmountsParameters, type PlanRebalanceFromAmountsReturnType } from '../actions/liquidity/planRebalanceFromAmounts.js'
import { rebalancePositionToLiquidity, type RebalancePositionToLiquidityParameters, type RebalancePositionToLiquidityReturnType } from '../actions/liquidity/rebalancePositionToLiquidity.js'
import { planRebalanceToLiquidity, type PlanRebalanceToLiquidityParameters, type PlanRebalanceToLiquidityReturnType } from '../actions/liquidity/planRebalanceToLiquidity.js'
import { rebalancePositionExactAmounts, type RebalancePositionExactAmountsParameters, type RebalancePositionExactAmountsReturnType } from '../actions/liquidity/rebalancePositionExactAmounts.js'
import { planRebalanceExactAmounts, type PlanRebalanceExactAmountsParameters, type PlanRebalanceExactAmountsReturnType } from '../actions/liquidity/planRebalanceExactAmounts.js'
import { planInventory, type PlanInventoryParameters } from '../actions/inventory/planInventory.js'
import { rebalanceInventory, type RebalanceInventoryParameters } from '../actions/inventory/rebalanceInventory.js'
import type { InventoryPlan, InventoryResult } from '@provablehq/veil-core'
import { waitForSwapOutput, type WaitForSwapOutputParameters, type WaitForSwapOutputReturnType } from '../actions/reads/waitForSwapOutput.js'
import type { Client } from '@provablehq/veil-core'
import {
  checkXstockMultiplier, createXstockContext,
  type CheckXstockMultiplierParameters, type CheckXstockMultiplierReturnType,
  type XstockActionsConfig, type XstockContext, type XstockMultiplier,
} from '@provablehq/dex-utils/xstock'
import { getTokenXstockMultiplier, type GetTokenXstockMultiplierParameters } from '../actions/xstock/getTokenXstockMultiplier.js'
import type { ComplianceProofs, FreezelistConfig, ProofInputProvider } from '../utils/proofs.js'
import { getPool, type GetPoolParameters, type GetPoolReturnType } from '../actions/reads/getPool.js'
import { getSlot, type GetSlotParameters, type GetSlotReturnType } from '../actions/reads/getSlot.js'
import {
  getSwapOutput,
  type GetSwapOutputParameters,
  type GetSwapOutputReturnType,
} from '../actions/reads/getSwapOutput.js'
import { isBlindedAddressUsed } from '../actions/reads/isBlindedAddressUsed.js'
import { isPoolInitialized } from '../actions/reads/isPoolInitialized.js'
import { isFeeTierValid } from '../actions/reads/isFeeTierValid.js'
import { isTickSpacingValid } from '../actions/reads/isTickSpacingValid.js'
import { getFeeToTickSpacing } from '../actions/reads/getFeeToTickSpacing.js'
import {
  getPosition,
  type GetPositionParameters,
  type GetPositionReturnType,
} from '../actions/reads/getPosition.js'
import { getTick, type GetTickParameters, type GetTickReturnType } from '../actions/reads/getTick.js'
import {
  getOwnedPositions,
  type GetOwnedPositionsParameters,
  type GetOwnedPositionsReturnType,
} from '../actions/reads/getOwnedPositions.js'
import {
  getOwnedPosition,
  type GetOwnedPositionParameters,
  type GetOwnedPositionReturnType,
} from '../actions/reads/getOwnedPosition.js'
import { getPoolCreator, type GetPoolCreatorParameters } from '../actions/reads/getPoolCreator.js'
import {
  getSwapExecution,
  type GetSwapExecutionParameters,
  type GetSwapExecutionReturnType,
} from '../actions/reads/getSwapExecution.js'
import { isGlobalPaused } from '../actions/reads/isGlobalPaused.js'
import { isPoolCreationOpen } from '../actions/reads/isPoolCreationOpen.js'
import { isTokenAllowed } from '../actions/reads/isTokenAllowed.js'
import { isTokenPaused } from '../actions/reads/isTokenPaused.js'
import { isPairPaused } from '../actions/reads/isPairPaused.js'
import { getFrozenPosition } from '../actions/reads/getFrozenPosition.js'
import {
  getTradeControls,
  type GetTradeControlsReturnType,
} from '../actions/reads/getTradeControls.js'
import { swap, type SwapParameters, type SwapReturnType, type SwapFromQuoteParameters } from '../actions/swap/swap.js'
import {
  claimSwapOutput,
  type ClaimSwapOutputParameters,
  type ClaimSwapOutputReturnType,
} from '../actions/swap/claimSwapOutput.js'
import {
  swapMultiHop,
  type SwapMultiHopParameters,
  type SwapMultiHopReturnType,
} from '../actions/swap/swapMultiHop.js'
import { createPool, type CreatePoolParameters, type CreatePoolReturnType } from '../actions/liquidity/createPool.js'
import { mint, type MintParameters, type MintReturnType } from '../actions/liquidity/mint.js'
import {
  previewMint,
  type PreviewMintParameters,
  type PreviewMintReturnType,
} from '../actions/liquidity/previewMint.js'
import {
  increaseLiquidity,
  type IncreaseLiquidityParameters,
  type IncreaseLiquidityReturnType,
} from '../actions/liquidity/increaseLiquidity.js'
import {
  decreaseLiquidity,
  type DecreaseLiquidityParameters,
  type DecreaseLiquidityReturnType,
} from '../actions/liquidity/decreaseLiquidity.js'
import { collect, type CollectParameters, type CollectReturnType } from '../actions/liquidity/collect.js'
import {
  planRebalance,
  type PlanRebalanceParameters,
  type RebalancePlan,
} from '../actions/liquidity/planRebalance.js'
import {
  rebalancePosition,
  type RebalancePositionParameters,
  type RebalancePositionReturnType,
} from '../actions/liquidity/rebalancePosition.js'
import { burn, type BurnParameters, type BurnReturnType } from '../actions/liquidity/burn.js'
import {
  getPrivateBalances,
  type GetPrivateBalancesParameters,
  type GetPrivateBalancesReturnType,
} from '../utils/records.js'
import {
  getPublicBalances,
  type GetPublicBalancesParameters,
  type GetPublicBalancesReturnType,
} from '../actions/reads/getPublicBalances.js'
import { getBalances, type GetBalancesParameters, type GetBalancesReturnType } from '../utils/balances.js'
import { pickInsertHint, type PickInsertHintParameters } from '../utils/tick-hints.js'
import { resolveDexImports, type ResolveDexImportsParameters } from '../utils/imports.js'
import { tokenData, listTokens, type TokenInfo } from '../utils/tokens.js'
import { quote, type QuoteParameters, type SwapQuote } from '../actions/swap/quote.js'
import { planSwap, type PlanSwapParameters, type SwapPlan } from '../actions/swap/planSwap.js'
import { reserveBlindedIdentity } from '../actions/blinding/reserveBlindedIdentity.js'
import { syncBlindedIdentities } from '../actions/blinding/syncBlindedIdentities.js'
import { recordBlindedSwap, type RecordBlindedSwapParameters } from '../actions/blinding/recordBlindedSwap.js'
import {
  getUnclaimedSwaps,
  type GetUnclaimedSwapsParameters,
  type GetUnclaimedSwapsReturnType,
} from '../actions/blinding/getUnclaimedSwaps.js'
import {
  reconcileSwapHistory,
  type ReconcileSwapHistoryParameters,
  type ReconcileSwapHistoryReturnType,
} from '../actions/blinding/reconcileSwapHistory.js'
import {
  memoryBlindedIdentityStore,
  type BlindedIdentityRecord,
  type BlindedIdentityStore,
} from '../utils/blinding/store.js'
import { ApiClient, authenticateWithAccount, defaultApiUrl, type ApiClientOptions } from '../api/client.js'

/**
 * Configuration for {@link shieldSwapActions}.
 *
 * @property api Off-chain DEX API wiring: constructor options, a
 *   preconstructed `ApiClient` (e.g. one already holding a JWT), or
 *   omitted for a chain-only client whose `.api` throws on first use.
 * @property program shield_swap program id every action defaults to. Set it
 *   once to point the whole surface at another deployment; per-call
 *   `program` still overrides.
 * @property proofs Default proof provider for swaps, claims, and liquidity.
 *   Defaults to automatic generation. Per-call literals or providers override
 *   it; `proofs: null` selects automatic generation for that call.
 * @property freezelists Overrides deployment lists; defaults to the known AMM,
 *   credits and USDCx lists. Per-call configuration overrides it.
 * @property blindedIdentities Where identities are reserved and swaps recorded,
 *   used by `reserveBlindedIdentity` and by `swap`, `swapMultiHop`, and
 *   `claimSwapOutput`. Defaults to a per-client in-memory store, so concurrent
 *   swaps through one client are safe out of the box; that store is lost on
 *   restart, which costs a chain rescan for the next counter and forgets any
 *   unclaimed swap, so pass `swapFileStore` from
 *   `@provablehq/shield-swap-sdk/node` for anything long-running. Ignored by
 *   wallet accounts, which derive identities the client never sees. A per-call
 *   `blindedIdentities: undefined` opts that call out of tracking entirely.
 * @property xstock xStock multiplier authority: the trusted Wallet Services `baseUrl` and an
 *   optional evidence `store`. Enables `getTokenXstockMultiplier`, `checkXstockMultiplier`, and share
 *   input (`amountIn: { shares }`) on `quote`. Omitted by default, in which case those calls
 *   throw; there is no implicit authority. Displaying shares works with the default in-memory
 *   evidence; quoting and swapping shares require a durable `store`.
 */
export type ShieldSwapActionsConfig = {
  api?: ApiClientOptions | ApiClient
  program?: string
  blindedIdentities?: BlindedIdentityStore
  proofs?: ProofInputProvider | null
  freezelists?: FreezelistConfig
  xstock?: XstockActionsConfig
}

/**
 * Defines the action surface {@link shieldSwapActions} adds to a client.
 *
 * @property planInventory Plans the underlying token's inventory without submitting.
 * @property rebalanceInventory Rebalances underlying records using shared core coordination.
 *
 * @property resolveDexImports Builds the `imports` map a write needs — the
 *   given token programs plus the DEX program's own declared imports. Every
 *   write action's `imports` parameter takes the result directly. Hits the
 *   network once per unique program.
 * @property tokenData Resolves a token by symbol or id against the client's
 *   network, so a caller can take `USDCx` from a person and hand an id to an
 *   action. Cached per client after the first call.
 * @property listTokens The network's token registry, cached per client.
 * @property quote Returns an API-backed quote accepted directly by swap, for 1–3 hops.
 * @property planSwap Turns "sell this for that" into an executable plan: the
 *   route from the API, tradeability checked on chain for every hop, the quote,
 *   a slippage floor, and the `imports` the write needs. Reads only.
 * @property previewMint Turns a deposit budget into the position a mint would
 *   open: the spacing-aligned bounds (from explicit ticks or a percentage width
 *   around the active tick), the liquidity that results, and how much of each
 *   side is actually consumed. Reads only — three mapping reads.
 * @property reserveBlindedIdentity Reserves the next unused blinded identity
 *   from the configured store and returns it for a swap's `blindedIdentity`.
 *   Required for concurrent swaps from one local account: deriving per swap
 *   from a chain read alone hands two swaps the same address and the second
 *   reverts on finalize. Local accounts only.
 * @property recordBlindedSwap Attaches a swap and its handle to the reservation
 *   that funded it, which is what lets
 *   {@link ShieldSwapActions.syncBlindedIdentities} tell a swapped identity from
 *   a claimed one and what makes the swap claimable from the store later.
 *   Resolves `false` when the store holds no reservation for the handle's
 *   address, as a wallet-derived identity does not. Store write, no network.
 * @property syncBlindedIdentities Reconciles stored reservations against the
 *   chain, promoting each to `swapped` or `claimed` once its blinded address
 *   appears on chain. Hits the network per unsettled record.
 * @property getUnclaimedSwaps Summarizes what this store's identities can still
 *   claim, reading `swap_outputs` rather than trusting stored statuses, with
 *   per-token totals and a rebuilt handle per entry so a claim can be made from
 *   the store alone. One mapping read per unsettled identity; writes nothing.
 * @property reconcileSwapHistory Walks the program's `claim_swap_output` history
 *   to recover which stored identities have already been claimed, and the swap
 *   ids and amounts involved. Expensive — one request per page plus one per
 *   claim call — so run it on first adopting a store, not periodically.
 * @property authenticateShieldSwap Authenticates the `.api` client by signing
 *   its challenge with the client's account. Most DEX API endpoints are
 *   bearer-gated; call once per session — the JWT lasts ~24h and renews
 *   automatically on expiry — or skip it by configuring the api with a
 *   long-lived `apiToken`. Hits the network (challenge + verify) and signs.
 *   Returns the session JWT for callers that persist it; rejects when the
 *   client has no account.
 * @property waitForSwapOutput Confirms the handle's transaction and polls its
 *   on-chain output until readable or the shared polling timeout expires. Never signs or submits a transaction.
 * @property authenticateApi Deprecated alias for
 *   {@link ShieldSwapActions.authenticateShieldSwap}.
 * @property api The off-chain DEX API client; throws on first use when no
 *   `api` was configured.
 */
export type ShieldSwapActions = {
  planInventory: (params: Omit<PlanInventoryParameters, 'api'>) => Promise<InventoryPlan>
  rebalanceInventory: (params: Omit<RebalanceInventoryParameters, 'api'>) => Promise<InventoryResult>
  waitForSwapOutput: (params: WaitForSwapOutputParameters) => Promise<WaitForSwapOutputReturnType>
  getPool: (params: GetPoolParameters) => Promise<GetPoolReturnType>
  getSlot: (params: GetSlotParameters) => Promise<GetSlotReturnType>
  getSwapOutput: (params: GetSwapOutputParameters) => Promise<GetSwapOutputReturnType>
  getPosition: (params: GetPositionParameters) => Promise<GetPositionReturnType>
  getOwnedPositions: (params?: GetOwnedPositionsParameters) => Promise<GetOwnedPositionsReturnType>
  getOwnedPosition: (params: GetOwnedPositionParameters) => Promise<GetOwnedPositionReturnType>
  getPoolCreator: (params: GetPoolCreatorParameters) => Promise<string | null>
  getSwapExecution: (params: GetSwapExecutionParameters) => Promise<GetSwapExecutionReturnType>
  getTick: (params: GetTickParameters) => Promise<GetTickReturnType>
  isBlindedAddressUsed: (params: { address: string; program?: string }) => Promise<boolean>
  isPoolInitialized: (params: { poolKey: string; program?: string }) => Promise<boolean>
  isFeeTierValid: (params: { fee: number; program?: string }) => Promise<boolean>
  isTickSpacingValid: (params: { tickSpacing: number; program?: string }) => Promise<boolean>
  getFeeToTickSpacing: (params: { fee: number; program?: string }) => Promise<number | null>
  isGlobalPaused: (params?: { program?: string }) => Promise<boolean>
  isPoolCreationOpen: (params?: { program?: string }) => Promise<boolean>
  isTokenAllowed: (params: { tokenId: string; program?: string }) => Promise<boolean>
  isTokenPaused: (params: { tokenId: string; program?: string }) => Promise<boolean>
  isPairPaused: (params: { token0: string; token1: string; program?: string }) => Promise<boolean>
  getFrozenPosition: (params: { positionTokenId: string; program?: string }) => Promise<number | null>
  getTradeControls: (params: { poolKey: string; program?: string }) => Promise<GetTradeControlsReturnType>
  getPrivateBalances: (params: GetPrivateBalancesParameters) => Promise<GetPrivateBalancesReturnType>
  getPublicBalances: (params: GetPublicBalancesParameters) => Promise<GetPublicBalancesReturnType>
  getBalances: (params?: GetBalancesParameters) => Promise<GetBalancesReturnType>
  pickInsertHint: (params: PickInsertHintParameters) => Promise<number>
  resolveDexImports: (params: ResolveDexImportsParameters) => Promise<Record<string, string>>
  tokenData: (symbolOrId: string) => Promise<TokenInfo>
  listTokens: () => Promise<TokenInfo[]>
  quote: (params: QuoteParameters) => Promise<SwapQuote>
  getTokenXstockMultiplier: (params: Omit<GetTokenXstockMultiplierParameters, 'xstock'>) => Promise<XstockMultiplier>
  checkXstockMultiplier: (params: Omit<CheckXstockMultiplierParameters, 'xstock'>) => Promise<CheckXstockMultiplierReturnType>
  planSwap: (params: PlanSwapParameters) => Promise<SwapPlan>
  previewMint: (params: PreviewMintParameters) => Promise<PreviewMintReturnType>
  reserveBlindedIdentity: (params?: { program?: string; maxScan?: number }) => Promise<BlindedIdentityRecord>
  recordBlindedSwap: (params: RecordBlindedSwapParameters) => Promise<boolean>
  syncBlindedIdentities: (params?: { program?: string }) => Promise<BlindedIdentityRecord[]>
  reconcileSwapHistory: (
    params?: Omit<ReconcileSwapHistoryParameters, 'store'>,
  ) => Promise<ReconcileSwapHistoryReturnType>
  getUnclaimedSwaps: (
    params?: Omit<GetUnclaimedSwapsParameters, 'store'>,
  ) => Promise<GetUnclaimedSwapsReturnType>
  swap: {
    (params: SwapParameters): Promise<SwapReturnType>
    (params: SwapFromQuoteParameters): Promise<SwapReturnType | SwapMultiHopReturnType>
  }
  claimSwapOutput: (params: ClaimSwapOutputParameters) => Promise<ClaimSwapOutputReturnType>
  swapMultiHop: (params: SwapMultiHopParameters) => Promise<SwapMultiHopReturnType>
  createPool: (params: CreatePoolParameters) => Promise<CreatePoolReturnType>
  mint: (params: MintParameters) => Promise<MintReturnType>
  increaseLiquidity: (params: IncreaseLiquidityParameters) => Promise<IncreaseLiquidityReturnType>
  decreaseLiquidity: (params: DecreaseLiquidityParameters) => Promise<DecreaseLiquidityReturnType>
  collect: (params: CollectParameters) => Promise<CollectReturnType>
  planRebalanceExactAmounts: (params: PlanRebalanceExactAmountsParameters) => Promise<PlanRebalanceExactAmountsReturnType>
  rebalancePositionExactAmounts: (params: RebalancePositionExactAmountsParameters) => Promise<RebalancePositionExactAmountsReturnType>
  planRebalanceToLiquidity: (params: PlanRebalanceToLiquidityParameters) => Promise<PlanRebalanceToLiquidityReturnType>
  rebalancePositionToLiquidity: (params: RebalancePositionToLiquidityParameters) => Promise<RebalancePositionToLiquidityReturnType>
  planRebalanceFromAmounts: (params: PlanRebalanceFromAmountsParameters) => Promise<PlanRebalanceFromAmountsReturnType>
  rebalancePositionFromAmounts: (params: RebalancePositionFromAmountsParameters) => Promise<RebalancePositionFromAmountsReturnType>
  planRebalance: (params: PlanRebalanceParameters) => Promise<RebalancePlan>
  rebalancePosition: (params: RebalancePositionParameters) => Promise<RebalancePositionReturnType>
  burn: (params: BurnParameters) => Promise<BurnReturnType>
  authenticateShieldSwap: () => Promise<string>
  /**
   * @deprecated Renamed to `authenticateShieldSwap`, which names the service it
   *   signs into — a client can also carry `authenticateProvableApi`, and "the
   *   API" does not say which one. Behaviour is identical. Removed in the next
   *   major.
   */
  authenticateApi: () => Promise<string>
  api: ApiClient
  xstock?: XstockContext
}

/**
 * Builds the DEX decorator for `client.extend()`.
 *
 * One surface, two provenances: chain-direct reads and writes sit flat on
 * the client (consensus-backed — the money path); the off-chain DEX API's
 * REST methods live under `.api`, so a call site always shows which world a
 * value came from. Omit `api` for a chain-only client.
 *
 * @param config DEX API wiring and the default program.
 * @returns A decorator: pass it to `client.extend(...)`.
 *
 * @example
 * const client = createWalletClient({ account, transport, proving })
 *   .extend(shieldSwapActions({ api: {} }))
 * const pool = await client.getPool({ poolKey })   // chain
 * const pools = await client.api.getPools()        // REST
 */
export function shieldSwapActions(config: ShieldSwapActionsConfig = {}) {
  /**
   * Builds the API client for a specific chain client.
   *
   * Deferred until the decorator receives its client, because the DEX API is
   * deployed per-network on separate hosts and only the client knows which
   * network it reads. Resolved per request, so `switchChain` re-targets the API
   * rather than leaving it on the network the client started from. An explicit
   * `baseUrl` still wins.
   */
  const buildApi = (client: Client): ApiClient | undefined => {
    if (config.api instanceof ApiClient) return config.api
    if (!config.api) return undefined
    return new ApiClient({
      ...config.api,
      // Applied after the spread and coalesced, so only a baseUrl that is
      // actually set overrides the derived host. Spreading `config.api` last
      // would let an explicit-but-undefined `baseUrl` — `process.env.X` with X
      // unset — win, and the ApiClient would fall back to its deprecated
      // testnet constant, silently pointing a mainnet client at testnet.
      baseUrl: config.api.baseUrl ?? (() => defaultApiUrl(client.transport.config.network)),
    })
  }

  // Thread the client-level program default under any per-call override.
  const withProgram = <P extends { program?: string }>(p: P): P => ({ ...p, program: p.program ?? config.program })

  // One store per decorator, shared by every client it extends: reservations
  // are per account, and a store built per client would let two clients on the
  // same key hand out the same counter.
  const blindedIdentities = config.blindedIdentities ?? memoryBlindedIdentityStore()

  // One authority context per decorator, so every client it extends shares the registry load
  // and the evidence ordering. Absent configuration leaves share actions to throw on use.
  const xstock: XstockContext | undefined = config.xstock ? createXstockContext(config.xstock) : undefined

  // `extend()` copies properties with Object.assign, which evaluates getters
  // eagerly — so the "no api" case is a proxy that throws actionably on
  // first USE instead of a lazy getter (which would throw at extend time).
  const missingApi = new Proxy({} as ApiClient, {
    get() {
      throw new Error(
        'No DEX API configured — pass shieldSwapActions({ api: { baseUrl } }) or construct an ApiClient yourself.',
      )
    },
  })

  return (client: Client): ShieldSwapActions => {
    const backingApi = buildApi(client)
    // Bind only this view to the outer client; a supplied API may be shared by
    // clients with different accounts, and its authentication stays on the original.
    const api = backingApi && 'recordProvider' in client && client.recordProvider ? new Proxy(backingApi, {
      get(target, key) {
        if (key === 'confirmAirdrop') return (address: string, options?: Parameters<ApiClient['confirmAirdrop']>[1]) =>
          target.confirmAirdrop(address, { ...options, recordClient: client })
        const value = Reflect.get(target, key, target)
        return typeof value === 'function' ? value.bind(target) : value
      },
    }) : backingApi
    // Supplied to every hint-deriving action so a caller without the WASM peer
    // gets the exact predecessor from the API's tick list rather than a
    // best-effort guess from the slot. Only consulted on that path, so a client
    // with the peer never pays the request.
    // The configured store, threaded to the actions that track identities.
    // Presence rather than truthiness: a caller who writes
    // `blindedIdentities: undefined` is opting out of tracking for that call, and
    // a truthy test would inject the default over the top of that intent. Absent
    // key means "not specified", which is what takes the default.
    // Preserve explicit per-call opt-outs as with the identity store.
    const withProofs = <P extends { proofs?: ComplianceProofs<readonly string[]>; freezelists?: FreezelistConfig }>(p: P): P =>
      ({ ...p, proofs: p.proofs === undefined ? config.proofs : p.proofs, freezelists: p.freezelists ?? config.freezelists })

    const withStore = <P extends { blindedIdentities?: BlindedIdentityStore }>(p: P): P =>
      'blindedIdentities' in p ? p : { ...p, blindedIdentities }

    const withTicks = <P extends { poolKey: string; initializedTicks?: unknown }>(p: P): P => {
      if (p.initializedTicks || !api) return p
      // Shared across the action's hints rather than fetched per hint: `mint`
      // derives two and would otherwise request the same list twice. A rejection
      // is cached with it, so both hints fall back to the slot together instead
      // of disagreeing about their source.
      let inFlight: Promise<number[]> | undefined
      return {
        ...p,
        initializedTicks: () =>
          (inFlight ??= api.getInitializedTicks(p.poolKey).then((r) => r.data ?? [])),
      }
    }
    return {
      planInventory: (p) => planInventory(client, { ...p, api: api ?? missingApi }),
      rebalanceInventory: (p) => rebalanceInventory(client, { ...p, api: api ?? missingApi }),
      getPool: (p) => getPool(client, withProgram(p)),
      getSlot: (p) => getSlot(client, withProgram(p)),
      waitForSwapOutput: (p) => waitForSwapOutput(client, p),
      getSwapOutput: (p) => getSwapOutput(client, withProgram(p)),
      getPosition: (p) => getPosition(client, withProgram(p)),
      getOwnedPositions: (p) => getOwnedPositions(client, withProgram(p ?? {})),
      getOwnedPosition: (p) => getOwnedPosition(client, withProgram(p)),
      getPoolCreator: (p) => getPoolCreator(client, withProgram(p)),
      getSwapExecution: (p) => getSwapExecution(client, withProgram(p)),
      getTick: (p) => getTick(client, withProgram(p) as GetTickParameters),
      isBlindedAddressUsed: (p) => isBlindedAddressUsed(client, withProgram(p)),
      isPoolInitialized: (p) => isPoolInitialized(client, withProgram(p)),
      isFeeTierValid: (p) => isFeeTierValid(client, withProgram(p)),
      isTickSpacingValid: (p) => isTickSpacingValid(client, withProgram(p)),
      getFeeToTickSpacing: (p) => getFeeToTickSpacing(client, withProgram(p)),
      isGlobalPaused: (p) => isGlobalPaused(client, withProgram(p ?? {})),
      isPoolCreationOpen: (p) => isPoolCreationOpen(client, withProgram(p ?? {})),
      isTokenAllowed: (p) => isTokenAllowed(client, withProgram(p)),
      isTokenPaused: (p) => isTokenPaused(client, withProgram(p)),
      isPairPaused: (p) => isPairPaused(client, withProgram(p)),
      getFrozenPosition: (p) => getFrozenPosition(client, withProgram(p)),
      getTradeControls: (p) => getTradeControls(client, withProgram(p)),
      getPrivateBalances: (p) => getPrivateBalances(client, p),
      getPublicBalances: (p) => getPublicBalances(client, p),
      getBalances: (p) => getBalances(client, api ?? missingApi, p),
      pickInsertHint: (p) => pickInsertHint(client, withTicks(withProgram(p))),
      resolveDexImports: (p) => resolveDexImports(client, withProgram(p)),
      tokenData: (symbolOrId) => tokenData(api ?? missingApi, symbolOrId),
      listTokens: () => listTokens(api ?? missingApi),
      quote: (p) => quote(client, { ...withProgram(p), api: p.api ?? api ?? missingApi, xstock: p.xstock ?? xstock }),
      getTokenXstockMultiplier: (p) => getTokenXstockMultiplier(client, { ...p, api: p.api ?? api, xstock }),
      checkXstockMultiplier: (p) => checkXstockMultiplier(client, { ...p, xstock }),
      planSwap: (p) => planSwap(client, api ?? missingApi, withProgram(p)),
      previewMint: (p) => previewMint(client, withProgram(p)),
      reserveBlindedIdentity: (p) =>
        reserveBlindedIdentity(client, { ...withProgram(p ?? {}), store: blindedIdentities }),
      recordBlindedSwap: (p) => recordBlindedSwap(blindedIdentities, p),
      syncBlindedIdentities: (p) =>
        syncBlindedIdentities(client, { ...withProgram(p ?? {}), store: blindedIdentities }),
      reconcileSwapHistory: (p) =>
        reconcileSwapHistory(client, { ...withProgram(p ?? {}), store: blindedIdentities }),
      getUnclaimedSwaps: (p) =>
        getUnclaimedSwaps(client, { ...withProgram(p ?? {}), store: blindedIdentities }),
      swap: ((p: SwapParameters | SwapFromQuoteParameters) => {
        if ('quote' in p) {
          if (config.program && p.quote.program !== config.program) {
            return Promise.reject(new Error('Quote program does not match the configured client program'))
          }
          return swap(client, withProofs(withStore({ ...p, xstock: p.xstock ?? xstock })))
        }
        return swap(client, withProofs(withStore(withProgram(p))))
      }) as ShieldSwapActions['swap'],
      claimSwapOutput: (p) => claimSwapOutput(client, withProofs(withStore(p))),
      swapMultiHop: (p) => swapMultiHop(client, withProofs(withStore(withProgram(p)))),
      createPool: (p) => createPool(client, withProgram(p)),
      mint: (p) => mint(client, withProofs(withTicks(withProgram(p)))),
      increaseLiquidity: (p) => increaseLiquidity(client, withProofs(withTicks(withProgram(p)))),
      decreaseLiquidity: (p) => decreaseLiquidity(client, withProgram(p)),
      collect: (p) => collect(client, withProofs(withProgram(p))),
      planRebalanceExactAmounts: (p) => planRebalanceExactAmounts(client, withProgram(p)),
      rebalancePositionExactAmounts: (p) => rebalancePositionExactAmounts(client, withProofs(withTicks(withProgram(p)))),
      planRebalanceToLiquidity: (p) => planRebalanceToLiquidity(client, withProgram(p)),
      rebalancePositionToLiquidity: (p) => rebalancePositionToLiquidity(client, withProofs(withTicks(withProgram(p)))),
      planRebalanceFromAmounts: (p) => planRebalanceFromAmounts(client, withProgram(p)),
      rebalancePositionFromAmounts: (p) => rebalancePositionFromAmounts(client, withProofs(withTicks(withProgram(p)))),
      planRebalance: (p) => planRebalance(client, withProgram(p)),
      rebalancePosition: (p) => rebalancePosition(client, withProofs(withTicks(withProgram(p)))),
      burn: (p) => burn(client, withProgram(p)),
      authenticateShieldSwap: () => authenticateWithAccount(api ?? missingApi, client.account),
      // Same function, not a wrapper: the two names must not drift while the
      // deprecated one is still supported.
      authenticateApi: () => authenticateWithAccount(api ?? missingApi, client.account),
        api: api ?? missingApi,
        ...(xstock ? { xstock } : {}),
    }
  }
}
