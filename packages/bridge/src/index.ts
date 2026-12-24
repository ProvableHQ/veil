export {
  createBridgeClient,
  type BridgeClient,
  type BridgeClientConfig,
} from './clients/createBridgeClient.js'
export {
  bridgeActions,
  type BridgeActions,
  type BridgeActionsConfig,
  type CircleBridgeConfig,
} from './clients/decorators/bridge.js'
export {
  createEvmClient,
  evmCustom,
  evmHttp,
  evmLocalAccount,
  evmPrivateKey,
  evmProvider,
  type EvmAccount,
  type EvmCallParameters,
  type EvmClient,
  type EvmClientConfig,
  type EvmHttpOptions,
  type EvmGetLogsParameters,
  type EvmLog,
  type EvmPublicClient,
  type EvmReceipt,
  type EvmRequest,
  type EvmTransactionParameters,
  type EvmTransport,
  type EvmTransaction,
  type EvmWalletClient,
} from './connections/evm.js'
export {
  createSolanaClient,
  DEFAULT_SOLANA_RPC_URL,
  solanaCustom,
  solanaHttp,
  solanaKeyPair,
  solanaWallet,
  type SolanaAccount,
  type SolanaClient,
  type SolanaClientConfig,
  type SolanaHttpOptions,
  type SolanaPublicClient,
  type SolanaRequest,
  type SolanaTransport,
  type SolanaWalletClient,
} from './connections/solana.js'
export {
  createAleoClient,
  aleoWallet,
  type AleoClient,
  type AleoClientConfig,
} from './connections/aleo.js'
export type { BridgeChainClient, BridgeChainClients } from './connections/resolve.js'

export { execute } from './actions/execute.js'
export { getRouteStatus } from './actions/getRouteStatus.js'
export { quote } from './actions/quote.js'
export { complete } from './actions/complete.js'
export { getStatus } from './actions/getStatus.js'
export { recover } from './actions/recover.js'
export { resume } from './actions/resume.js'
export { wait } from './actions/wait.js'
export { shield } from './actions/shield.js'
export { unshield } from './actions/unshield.js'
export { createBridgeCheckpoint } from './actions/createBridgeCheckpoint.js'
export { version } from './version.js'
export { hyperlane, xreserve, type ProtocolHelperRegistry } from './protocols/index.js'
export { buildXReserveBurnCall } from './builders/buildXReserveBurnCall.js'
export type { ComplianceProofs, ComplianceProofProvider, ComplianceProofContext, SuppliedComplianceProof, MerkleProofInput } from './types/compliance.js'
export {
  bridgeFreezelistProofRequest,
  unshieldFreezelistProofGrant,
  xReserveBurnFreezelistProofGrant,
  type BridgeFreezelistParameters,
} from './builders/freezelist.js'
export { buildAleoHyperlaneTransferRemoteCall } from './builders/buildAleoHyperlaneTransferRemoteCall.js'

export { DEFAULT_BRIDGE_REGISTRY } from './registry/default.js'
export { validateBridgeRegistry } from './registry/validate.js'

export type {
  CctpOptions,
  AleoMintMode,
  AleoPrivacyCapability,
  AleoPrivacyKind,
  BridgeAssetKind,
  BridgeAssetLocator,
  BridgeChainFamily,
  BridgeCheckpoint,
  BridgeIntent,
  BridgeProgress,
  BridgeProgressNext,
  BridgeEnvironment,
  BridgeEndpoint,
  BridgeExecutionStep,
  BridgeExecutionStepKind,
  BridgeFee,
  BridgeNextAction,
  BridgeProtocol,
  BridgeRegistry,
  BridgeRouteAvailability,
  BridgeStepExecutor,
  BridgePlan,
  BridgeReceipt,
  BridgeStatus,
  GetAssetsParameters,
  GetRoutesParameters,
  PrepareParameters,
  ProtocolBridgeAsset,
  ProtocolBridgeChain,
  ProtocolBridgeRoute,
  AleoMappingPauseSource,
  BridgePauseSource,
  EvmPausedSource,
} from './types/protocol.js'
export type {
  CircleOptions,
  CompleteCircleOptions,
  ExecuteCircleOptions,
  QuoteCircleOptions,
  CircleRecoveryOptions,
  ResumeCircleOptions,
  ExecuteParameters,
  CompleteParameters,
  GetRouteStatusParameters,
  GetStatusParameters,
  QuoteParameters,
  RecoverParameters,
  ResumeParameters,
  WaitParameters,
  BridgeExecution,
  BridgeExecutionKind,
  BridgeQuote,
  BridgeQuoteKind,
  BridgeQuotePricing,
  BridgeRouteStatus,
  BridgeRouteStatusSource,
  BridgeRouteStatusSourceState,
} from './types/actions.js'
export type {
  EvmHyperlaneRouteMetadata,
  EvmHyperlaneRouterType,
  EvmHyperlaneTransferExecution,
  EvmHyperlaneTransferQuote,
} from './types/evm.js'
export type {
  EvmXReserveRouteMetadata,
  EvmXReserveTransferExecution,
  EvmXReserveTransferQuote,
  WalletPreparedXReserveDeposit,
  GetXReserveAttestationParameters,
  XReserveAttestationResult,
  XReserveHttpResponse,
  XReserveHttpTransport,
} from './types/xreserve.js'
export type {
  AleoWalletClient,
  AleoPrivacyExecution,
  AleoHyperlaneGasQuote,
  AleoHyperlaneTransferRemoteCall,
  AleoHyperlaneTransferRemoteExecution,
  ExecuteAleoHyperlaneTransferRemoteParameters,
  ExecuteXReserveBurnParameters,
  ExecuteXReservePrivateMintParameters,
  ShieldParameters,
  UnshieldParameters,
  XReserveBurnCall,
  XReserveBurnExecution,
  XReserveBurnMode,
  XReservePrivateMintExecution,
} from './types/aleo.js'
export type {
  SolanaHyperlaneRouteMetadata,
  SolanaHyperlaneSplRouteMetadata,
  SolanaHyperlaneTransferMetadata,
  SolanaHyperlaneTransferExecution,
  SolanaHyperlaneTransferQuote,
} from './types/solana.js'

export {
  aleoAddressToBytes32,
  bytes32ToAleoAddress,
  aleoProgramAddress,
  buildXReserveDepositPayload,
  buildXReserveHookData,
  buildXReservePrivateMintHookData,
  calculateXReserveDepositNonce,
  calculateXReserveMessageHash,
  deriveXReservePrivateMintAddressCommitment,
  deriveXReservePrivateMintSecretNonce,
  evmAddressToXReserveBytes32,
  SHIELDED_USDCX_DOMAIN,
  SHIELDED_USDCX_DOMAIN_MAINNET,
  SHIELDED_USDCX_DOMAIN_TESTNET,
  xReserveViewKeyToScalar,
  xReserveDepositNonceFromPayload,
  xReserveHexToAleoBytes,
  xReservePrivateMintCommitmentFromHookData,
} from './utils/xreserve.js'
export {
  findXReservePrivateMintIdentity,
  memoryXReservePrivateMintIdentityStore,
  reserveXReservePrivateMintIdentity,
  type XReservePrivateMintIdentity,
  type XReservePrivateMintIdentityStore,
} from './utils/xreservePrivateMintStore.js'
export {
  evmAddressToAleoHyperlaneRecipient,
  solanaAddressToAleoHyperlaneRecipient,
} from './utils/hyperlane.js'
export {
  readHyperlaneDelivery,
  type ReadHyperlaneDeliveryParameters,
} from './utils/hyperlaneDelivery.js'
export {
  readXReserveDelivery,
  type ReadXReserveDeliveryParameters,
} from './utils/xreserveDelivery.js'

export { BridgeError, BridgeRoutePausedError, PrivateHyperlaneSubmissionError } from './errors/bridgeErrors.js'
export { formatDecimalAmount, parseDecimalAmount } from './utils/units.js'

export type { EvmCctpTransferQuote, EvmCctpTransferExecution } from './types/cctp.js'

export type { VerulinkQuote, VerulinkExecution } from './types/verulink.js'

export type { HyperlaneAddressEncoding, HyperlaneOptions, HyperlaneClaimOptions, ReadHyperlaneClaimableAmountParameters, ScanHyperlaneAddressEncodingsParameters, HyperlaneAddressEncodingEntry, HyperlaneAddressEncodingScanResult } from './types/hyperlane.js'
export { hyperlanePrivateClaimGrants, readHyperlaneClaimableAmount, scanHyperlaneAddressEncodings } from './protocols/hyperlane/privateMint.js'
export { hyperlaneCommitmentToLimbs } from './utils/hyperlane.js'

export {
  calculateHyperlanePrivateTransferAmount,
  readHyperlanePrivateTransferFeeBps,
  planHyperlanePrivateTransferFees,
  quoteAleoHyperlanePrivateTransfer,
} from './protocols/hyperlane/privateTransferFees.js'
export type {
  HyperlanePrivateTransferAmount,
  HyperlanePrivateTransferFees,
  QuoteAleoHyperlanePrivateTransferParameters,
  AleoHyperlanePrivateTransferQuote,
} from './types/hyperlanePrivateTransfer.js'

export { buildAleoHyperlanePrivateTransferCall, hyperlanePrivateTransferGrants } from './protocols/hyperlane/privateTransferCall.js'
export { executeAleoHyperlanePrivateTransfer } from './protocols/hyperlane/privateTransfer.js'
export type {
  HyperlanePrivateTransferOptions,
  BuildAleoHyperlanePrivateTransferParameters,
  AleoHyperlanePrivateTransferCall,
  ExecuteAleoHyperlanePrivateTransferParameters,
  AleoHyperlanePrivateTransferExecution,
} from './types/hyperlanePrivateTransfer.js'

// Shares convert only at explicit UI boundaries; transaction amounts remain raw.
export {
  xstockActions, getXstockMultiplier, checkXstockMultiplier, createXstockContext,
  xstockSharesToToken, assertXstockMultiplierIsCurrent, recheckXstockSharesOnBroadcast,
  formatXstockShares, parseXstockShares, verifyXstockShares, assertXstockMultiplierUsable,
  emptyXstockEvidenceState, xstockSourceKey, XstockReadError, XstockMultiplierChangedError,
} from '@provablehq/dex-utils/xstock'
export type {
  XstockActions, XstockActionsConfig, XstockContext, XstockMultiplier, XstockFactor, XstockShares, XstockShareAmount,
  XstockEvidenceStore, XstockEvidenceState, XstockEvidence, XstockSource, XstockReadFailure,
} from '@provablehq/dex-utils/xstock'
