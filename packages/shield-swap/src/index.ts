// Generated bindings: typed structs/records, decoders, and the contract factory
// for shield_swap. Regenerate with `pnpm generate` (ABI via `pnpm regen-abi`).
export * from './generated/shield_swap.js'

// Chain-direct reads (trust-critical: values come from the node, not the API).
export { getPool, type GetPoolParameters, type GetPoolReturnType } from './actions/reads/getPool.js'
export { getSlot, type GetSlotParameters, type GetSlotReturnType } from './actions/reads/getSlot.js'
export {
  getSwapOutput,
  type GetSwapOutputParameters,
  type GetSwapOutputReturnType,
} from './actions/reads/getSwapOutput.js'
export { waitForSwapOutput, type WaitForSwapOutputParameters, type WaitForSwapOutputReturnType } from './actions/reads/waitForSwapOutput.js'
export {
  getPublicBalances,
  type GetPublicBalancesParameters,
  type GetPublicBalancesReturnType,
} from './actions/reads/getPublicBalances.js'
export { isBlindedAddressUsed } from './actions/reads/isBlindedAddressUsed.js'
export { isPoolInitialized } from './actions/reads/isPoolInitialized.js'
export { isFeeTierValid } from './actions/reads/isFeeTierValid.js'
export { isTickSpacingValid } from './actions/reads/isTickSpacingValid.js'
export { getFeeToTickSpacing } from './actions/reads/getFeeToTickSpacing.js'
export {
  getPosition,
  type GetPositionParameters,
  type GetPositionReturnType,
} from './actions/reads/getPosition.js'
export { getTick, type GetTickParameters, type GetTickReturnType } from './actions/reads/getTick.js'
export {
  getOwnedPositions,
  type GetOwnedPositionsParameters,
  type GetOwnedPositionsReturnType,
  type OwnedPosition,
  type OwnedPositionState,
} from './actions/reads/getOwnedPositions.js'
export {
  getOwnedPosition,
  type GetOwnedPositionParameters,
  type GetOwnedPositionReturnType,
} from './actions/reads/getOwnedPosition.js'
export {
  getPoolCreator,
  type GetPoolCreatorParameters,
} from './actions/reads/getPoolCreator.js'
export {
  getSwapExecution,
  type GetSwapExecutionParameters,
  type GetSwapExecutionReturnType,
  type SwapExecutionHop,
} from './actions/reads/getSwapExecution.js'

// Control-state reads: the pause/allowlist/freeze gates the finalize asserts,
// as cheap pre-flight checks, plus the batched getTradeControls verdict.
export { isGlobalPaused } from './actions/reads/isGlobalPaused.js'
export { isPoolCreationOpen } from './actions/reads/isPoolCreationOpen.js'
export { isTokenAllowed } from './actions/reads/isTokenAllowed.js'
export { isTokenPaused } from './actions/reads/isTokenPaused.js'
export { isPairPaused } from './actions/reads/isPairPaused.js'
export { getFrozenPosition } from './actions/reads/getFrozenPosition.js'
export {
  getTradeControls,
  type GetTradeControlsReturnType,
} from './actions/reads/getTradeControls.js'

// Blinded identity (private-swap identity lifecycle). Local derivation lazily
// loads the optional @provablehq/sdk peer; wallet accounts never need it.
export {
  deriveBlindingFactor,
  deriveBlindedAddress,
  nextBlindedIdentity,
  viewKeyToScalar,
  BLINDING_FACTOR_DOMAIN,
  CLAIM_OR_SWAP_DOMAIN,
  type BlindedIdentity,
  type NextBlindedIdentityParameters,
} from './utils/blinding/identity.js'

// Reservation: what makes concurrent swaps from one local account safe, by
// never handing out a counter whose swap has not settled.
export {
  reserveBlindedIdentity,
  type ReserveBlindedIdentityParameters,
} from './actions/blinding/reserveBlindedIdentity.js'
export {
  syncBlindedIdentities,
  type SyncBlindedIdentitiesParameters,
} from './actions/blinding/syncBlindedIdentities.js'
export { recordBlindedSwap } from './actions/blinding/recordBlindedSwap.js'
export {
  getUnclaimedSwaps,
  type UnclaimedSwap,
  type GetUnclaimedSwapsParameters,
  type GetUnclaimedSwapsReturnType,
} from './actions/blinding/getUnclaimedSwaps.js'
export {
  reconcileSwapHistory,
  type ReconciledClaim,
  type ReconcileSwapHistoryParameters,
  type ReconcileSwapHistoryReturnType,
} from './actions/blinding/reconcileSwapHistory.js'
export {
  memoryBlindedIdentityStore,
  type BlindedIdentityRecord,
  type BlindedIdentityStatus,
  type BlindedIdentityStore,
  type PersistedClaim,
} from './utils/blinding/store.js'

// The two-phase private swap: request → (chain computes) → claim.
export {
  swap,
  type SwapHandle,
  type SwapParameters, type SwapFromQuoteParameters,
  type SwapReturnType,
} from './actions/swap/swap.js'
export {
  claimSwapOutput,
  SwapOutputNotFinalizedError,
  type ClaimSwapOutputParameters,
  type ClaimSwapOutputReturnType,
} from './actions/swap/claimSwapOutput.js'

// The multi-hop variant: 2–3 pools in one atomic route, same two-phase
// shape. claimSwapOutput is unified — it claims multi-hop handles too.
export {
  swapMultiHop,
  type MultiHopSwapHandle,
  type SwapMultiHopParameters,
  type SwapMultiHopReturnType,
} from './actions/swap/swapMultiHop.js'

// Off-chain DEX API client (trusted convenience layer; typed from the
// service's own OpenAPI via `pnpm regen-openapi`).
export {
  ApiClient,
  ApiError,
  DEFAULT_API_URL,
  authenticateWithAccount,
  type ApiClientOptions,
  type ConfirmAirdropResult,
} from './api/client.js'

// Wallet-signer InputRequest builders + the connect-time algorithm grants.
export {
  SHIELD_SWAP_ALGORITHM_GRANTS,
  shieldSwapAlgorithmGrants,
  type ShieldSwapAlgorithmGrantsParameters,
  BLINDING_MEMBERSHIP_MAPPING,
  BLINDING_FACTOR_ALGORITHM,
  BLINDED_ADDRESS_ALGORITHM,
  blindingFactorIssueRequest,
  blindedAddressIssueRequest,
  blindingFactorResolveRequest,
  blindedAddressResolveRequest,
} from './utils/blinding/requests.js'
export {
  DEFAULT_PROGRAM,
  SHIELD_SWAP,
  SHIELD_SWAP_ROUTER,
  SHIELD_SWAP_LP_ROUTER,
  SHIELD_SWAP_REBALANCE_ROUTER,
  SHIELD_SWAP_FREEZELIST,
  SHIELD_SWAP_MULTISIG,
  ROUTER_ADDRESSES,
} from './constants.js'

// Record selection + record-derived balances (local-signer path; wallet
// signers select records wallet-side via record InputRequests).
export {
  parseTokenRecordInfo,
  selectTokenRecord,
  selectPositionNFT,
  listPositionNFTs,
  resolveTokenRecord,
  positionTokenIdFromPlaintext,
  getPrivateBalances,
  type TokenRecordInfo,
  type PositionNFTInfo,
  type SelectTokenRecordParameters,
  type SelectPositionNFTParameters,
  type ListPositionNFTsParameters,
  type GetPrivateBalancesParameters,
  type GetPrivateBalancesReturnType,
} from './utils/records.js'

// Combined public + private + total balances (composes the API and records).
export {
  getBalances,
  type GetBalancesParameters,
  type GetBalancesReturnType,
  type BalanceEntry,
} from './utils/balances.js'

// Liquidity lifecycle: create a pool, mint a position, deepen it, shrink it,
// collect owed tokens, and burn the drained position.
export { createPool, type CreatePoolParameters, type CreatePoolReturnType } from './actions/liquidity/createPool.js'
export { mint, type MintParameters, type MintReturnType } from './actions/liquidity/mint.js'
export {
  previewMint,
  type PreviewMintParameters,
  type PreviewMintReturnType,
} from './actions/liquidity/previewMint.js'
export {
  formatMintPositionRequest,
  formatRebalanceAssets,
  formatRebalanceRequest,
  type MintPositionRequestInput,
  type RebalanceAssetsInput,
  type RebalanceRequestInput,
} from './utils/params.js'
export {
  planRebalance,
  selectRebalanceEntry,
  type PlanRebalanceParameters,
  type RebalancePlan,
  type RebalanceAmountParameters,
  type RebalancePoolState,
  type RebalancePositionState,
  type RebalanceSizing,
  type RebalanceSlotState,
  type RebalanceStateOverrides,
  type RebalanceTickState,
} from './actions/liquidity/planRebalance.js'
export {
  rebalancePosition,
  type RebalancePositionParameters,
  type RebalancePositionReturnType,
} from './actions/liquidity/rebalancePosition.js'
export { planRebalanceExactAmounts, type PlanRebalanceExactAmountsParameters, type PlanRebalanceExactAmountsReturnType } from './actions/liquidity/planRebalanceExactAmounts.js'
export { rebalancePositionExactAmounts, type RebalancePositionExactAmountsParameters, type RebalancePositionExactAmountsReturnType } from './actions/liquidity/rebalancePositionExactAmounts.js'
export { planRebalanceToLiquidity, type PlanRebalanceToLiquidityParameters, type PlanRebalanceToLiquidityReturnType } from './actions/liquidity/planRebalanceToLiquidity.js'
export { rebalancePositionToLiquidity, type RebalancePositionToLiquidityParameters, type RebalancePositionToLiquidityReturnType } from './actions/liquidity/rebalancePositionToLiquidity.js'
export { planRebalanceFromAmounts, type PlanRebalanceFromAmountsParameters, type PlanRebalanceFromAmountsReturnType } from './actions/liquidity/planRebalanceFromAmounts.js'
export { rebalancePositionFromAmounts, type RebalancePositionFromAmountsParameters, type RebalancePositionFromAmountsReturnType } from './actions/liquidity/rebalancePositionFromAmounts.js'
export {
  increaseLiquidity,
  type IncreaseLiquidityParameters,
  type IncreaseLiquidityReturnType,
} from './actions/liquidity/increaseLiquidity.js'
export {
  decreaseLiquidity,
  type DecreaseLiquidityParameters,
  type DecreaseLiquidityReturnType,
} from './actions/liquidity/decreaseLiquidity.js'
export { collect, type CollectParameters, type CollectReturnType } from './actions/liquidity/collect.js'
export { burn, type BurnParameters, type BurnReturnType } from './actions/liquidity/burn.js'
export { pickInsertHint, type PickInsertHintParameters } from './utils/tick-hints.js'
export { resolveDexImports, type ResolveDexImportsParameters } from './utils/imports.js'
export { tokenData, listTokens, type TokenInfo } from './utils/tokens.js'
export { quote, type QuoteParameters, type SwapQuote, type SwapQuoteHop } from './actions/swap/quote.js'
export { planSwap, type SwapPlan, type PlanSwapParameters } from './actions/swap/planSwap.js'
export { parseUnits, formatUnits } from './utils/units.js'

// Local key/id derivation (BHP256 struct hash via the optional
// @provablehq/sdk peer) — address pools, ticks, swaps, and positions without
// a network round trip. Actions fill the ids best-effort; these helpers
// compute them explicitly.
export {
  derivePoolKey,
  deriveTickKey,
  deriveSwapId,
  derivePositionTokenId,
  deriveMultiHopSwapId,
  formatSwapKeyPreimage,
  formatSwapMultiHopRequestPreimage,
  sortTokenPair,
  type DerivePoolKeyParameters,
  type DeriveTickKeyParameters,
  type DeriveSwapIdParameters,
  type DerivePositionTokenIdParameters,
  type DeriveMultiHopSwapIdParameters,
} from './utils/keys.js'

// Pure strategy primitives (no I/O): prices, impact, valuation, fee APR.
export {
  poolPrice,
  priceImpact,
  portfolioValue,
  feeAprEstimate,
  type PoolPriceInput,
  type PriceImpactInput,
  type Holding,
  type FeeAprEstimateInput,
} from './utils/derivations.js'

// One-surface composition: chain reads flat, API under `.api`.
export { shieldSwapActions, type ShieldSwapActionsConfig, type ShieldSwapActions } from './decorators/shieldSwapActions.js'

// Swap parameter helpers: intent → contract args (pure), deadline, and
// nonces.
export {
  resolveSwapParams,
  resolveMultiHopParams,
  getDeadline,
  generateSwapNonce,
  generateFieldNonce,
  formatSwapHop,
  formatSwapHopSlots,
  EMPTY_SWAP_HOP_LITERAL,
  type ResolveSwapParamsInput,
  type ResolvedSwapParams,
  type ResolveMultiHopParamsInput,
  type ResolvedMultiHopParams,
  type SwapHopInput,
  type SwapPoolState,
  type SwapSlotState,
} from './utils/params.js'
export { roundTickToSpacing } from './utils/tick-math.js'
export {
  Q128,
  U256_MAX,
  MIN_TICK,
  MIN_TICK_SENTINEL,
  MAX_TICK,
  MAX_TICK_SENTINEL,
  MIN_SQRT_RATIO_X128,
  MAX_SQRT_RATIO_X128,
  toU256Parts,
  fromU256Parts,
  formatU256Literal,
  mulDiv,
  amount0DeltaX128,
  amount1DeltaX128,
  getSqrtPriceAtTickX128,
  getTickEstimateX128,
  u256WrappingSub,
  feeGrowthInside,
  feeOwed,
  amountsForLiquidity,
  liquidityForAmounts,
  liquidityForAmount,
} from './utils/q128.js'
export {
  resolveTokenRoute,
  tokenIdToProgram,
  programToTokenId,
  clearRouteCache,
  type TokenRoute,
  type ResolveTokenRouteParameters,
} from './utils/routing.js'
export {
  EMPTY_MERKLE_PROOF,
  EMPTY_MERKLE_PROOFS,
  resolveProofPair,
  resolveProofInput,
  walletFreezelistProofProvider,
  type ProofInputProvider,
  type WalletFreezelistProofParameters,
  formatMerkleProofPair,
  type MerkleProofInput,
  type ProofContext,
  type ProofProvider,
  type SuppliedComplianceProof,
  type ComplianceProofs,
  type FreezelistConfig,
  type SwapProofs,
  type ClaimProofs,
  type MintProofs,
  type IncreaseProofs,
  type CollectProofs,
  type RebalanceProofs,
} from './utils/proofs.js'
export {
  detectTokenStandard,
  type TokenStandard,
  type DetectTokenStandardParameters,
} from './utils/detectTokenStandard.js'

export { shieldSwapFreezelistGrants, type ShieldSwapFreezelistGrantsParameters } from './utils/freezelistGrants.js'

export { planInventory, type PlanInventoryParameters } from './actions/inventory/planInventory.js'
export { rebalanceInventory, type RebalanceInventoryParameters } from './actions/inventory/rebalanceInventory.js'

// xStock shares convert only at explicit boundaries; transaction amounts remain raw.
export {
  formatXstockShares, parseXstockShares, verifyXstockShares, assertXstockMultiplierUsable,
  checkXstockMultiplier, xstockSharesToToken, assertXstockMultiplierIsCurrent, recheckXstockSharesOnBroadcast, createXstockContext,
} from '@provablehq/dex-utils/xstock'
export { emptyXstockEvidenceState, xstockSourceKey, XstockReadError, XstockMultiplierChangedError } from '@provablehq/dex-utils/xstock'
export type {
  XstockActionsConfig, XstockContext, XstockMultiplier, XstockFactor, XstockShares, XstockShareAmount, XstockReadFailure,
  XstockSharesToTokenParameters, XstockSharesToTokenReturnType, AssertXstockMultiplierIsCurrentParameters, RecheckXstockSharesOnBroadcastParameters,
  XstockEvidenceStore, XstockEvidenceState, XstockEvidence, XstockSource,
  CheckXstockMultiplierParameters, CheckXstockMultiplierReturnType,
} from '@provablehq/dex-utils/xstock'
export { getTokenXstockMultiplier } from './actions/xstock/getTokenXstockMultiplier.js'
export type { GetTokenXstockMultiplierParameters } from './actions/xstock/getTokenXstockMultiplier.js'
export { getXstockTokenKey } from './utils/xstock.js'
