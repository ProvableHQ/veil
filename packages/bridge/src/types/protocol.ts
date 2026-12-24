import type { HyperlaneOptions } from './hyperlane.js'
import type { XstockShares } from '@provablehq/dex-utils/xstock'

/** Identifies the protocol that carries a bridge transfer. */
export type BridgeProtocol = 'xreserve' | 'hyperlane' | 'cctp' | 'verulink'

/** Identifies the deployment environment selected by a bridge client. */
export type BridgeEnvironment = 'mainnet' | 'testnet'

/** Identifies the transaction model used by a chain. */
export type BridgeChainFamily = 'aleo' | 'evm' | 'solana'

/**
 * Describes a chain known to the protocol bridge registry.
 *
 * @property id Stable SDK identifier used by assets and routes.
 * @property displayName Human-readable chain name.
 * @property family Transaction model used to prepare transfer steps.
 * @property environment Deployment environment containing the chain.
 * @property nativeCurrencySymbol Symbol used to pay transaction fees.
 * @property protocolDomains Protocol-specific domain identifiers when known.
 */
export type ProtocolBridgeChain = {
  id: string
  displayName: string
  family: BridgeChainFamily
  environment: BridgeEnvironment
  nativeCurrencySymbol: string
  protocolDomains?: Partial<Record<BridgeProtocol, string | number>> | undefined
}

/** Identifies how an asset exists on its chain. */
export type BridgeAssetKind = 'native' | 'token'

/**
 * Locates a token on its chain.
 *
 * @property kind Namespace containing the identifier.
 * @property value Contract, program, mint, or native-denom identifier.
 * @property tokenId Optional token identifier within a shared token program.
 */
export type BridgeAssetLocator = {
  kind: 'aleo-program' | 'evm-contract' | 'solana-mint' | 'native'
  value: string
  tokenId?: string | undefined
}

/** Identifies the Aleo transition family used to convert an asset between public and private state. */
export type AleoPrivacyKind = 'arc20' | 'arc22'

/**
 * Describes how an Aleo asset converts between public balances and private records.
 *
 * @property kind ABI family that determines the transition names and input order.
 * @property program Program containing the public balance and private `Token` record.
 * @property freezelistProgram Optional reviewed program owning the ARC-22 freeze-list root. Omitted when unverified; required for automatic, annotated, provider, and wallet-derived compliance proofs.
 */
export type AleoPrivacyCapability = {
  kind: AleoPrivacyKind
  program: string
  freezelistProgram?: string | undefined
}

/**
 * Describes one chain-specific representation of a bridgeable asset.
 *
 * @property id Stable registry identifier, scoped to one chain.
 * @property key Stable caller-facing asset identifier within the chain.
 * @property chainId Chain carrying this representation.
 * @property symbol Display symbol.
 * @property name Human-readable asset name.
 * @property decimals Number of decimal places accepted in raw token amounts; xStock shares require explicit multiplier conversion.
 * @property kind Whether the representation is native currency or a token.
 * @property locator Onchain identifier when the deployment is known.
 * @property addressValidationRegex Optional recipient validation expression.
 * @property privacy Optional Aleo public/private conversion capability.
 * @example
 * const asset: ProtocolBridgeAsset = registry.assets.find(asset => asset.id === 'aleo/nvdax')!
 */
export type ProtocolBridgeAsset = {
  id: string
  key: string
  chainId: string
  symbol: string
  name: string
  decimals: number
  kind: BridgeAssetKind
  locator?: BridgeAssetLocator | undefined
  addressValidationRegex?: string | undefined
  privacy?: AleoPrivacyCapability | undefined
}

/** Reports whether a route has enough reviewed metadata for execution. */
export type BridgeRouteAvailability = 'active' | 'metadata-required' | 'disabled'

/**
 * Locates an Aleo program mapping whose boolean value halts a route when true.
 *
 * Every Aleo program in a bridge route asserts its pause flag inside `finalize`,
 * so a true value makes the transfer transaction fail on chain.
 *
 * @property chainId Registry chain identifier whose Aleo client reads the mapping.
 * @property kind Discriminator for an Aleo mapping probe.
 * @property program Program that owns the mapping, such as `usdcx_bridge_v2.aleo`.
 * @property mapping Mapping name. Older programs use `pause` or `paused`; programs built from the current Leo template use `pause__`.
 * @property key Literal mapping key. Older programs key the flag under `true`; `pause__` mappings key it under `false`.
 */
export type AleoMappingPauseSource = {
  chainId: string
  kind: 'aleo-mapping'
  program: string
  mapping: string
  key: string
}

/**
 * Locates an EVM contract exposing an OpenZeppelin-style `paused()` view.
 *
 * @property chainId Registry chain identifier whose EVM client performs the call.
 * @property kind Discriminator for an EVM `paused()` probe.
 * @property address Contract address answering `paused()`.
 */
export type EvmPausedSource = {
  chainId: string
  kind: 'evm-paused'
  address: string
}

/** Identifies one on-chain pause flag a route depends on. */
export type BridgePauseSource = AleoMappingPauseSource | EvmPausedSource

/**
 * Describes one directional protocol route.
 *
 * @property id Stable route identifier.
 * @property protocol Protocol responsible for delivery.
 * @property environment Deployment environment containing both endpoints.
 * @property sourceAssetId Registry id of the debited asset.
 * @property destinationAssetId Registry id of the delivered asset.
 * @property availability Readiness for transaction execution.
 * @property deploymentId Upstream protocol deployment identifier when known.
 * @property source Reference used to audit the route metadata.
 * @property metadata Protocol-specific non-secret configuration.
 * @property pauseSources On-chain pause flags that halt the route when set. Omitted when the route has no reviewed pause flags; `getRouteStatus` then reports no sources.
 */
export type ProtocolBridgeRoute = {
  id: string
  protocol: BridgeProtocol
  environment: BridgeEnvironment
  sourceAssetId: string
  destinationAssetId: string
  availability: BridgeRouteAvailability
  deploymentId?: string | undefined
  source?: string | undefined
  metadata?: Readonly<Record<string, string | number | boolean>> | undefined
  pauseSources?: readonly BridgePauseSource[] | undefined
}

/**
 * Selects chain-specific assets from a bridge registry.
 *
 * @property environment Optional mainnet or testnet filter. Defaults to both environments.
 * @property chainId Optional registry chain identifier filter. Defaults to all chains.
 * @property symbol Optional case-insensitive token symbol filter. Defaults to all symbols.
 */
export type GetAssetsParameters = {
  environment?: BridgeEnvironment | undefined
  chainId?: string | undefined
  symbol?: string | undefined
}

/**
 * Selects directional routes from a bridge registry.
 *
 * @property environment Optional mainnet or testnet filter. Defaults to both environments.
 * @property protocol Optional bridge provider filter. Defaults to all providers.
 * @property sourceChainId Optional source registry chain identifier. Defaults to all source chains.
 * @property destinationChainId Optional destination registry chain identifier. Defaults to all destination chains.
 * @property symbol Optional case-insensitive source or destination token symbol. Defaults to all symbols.
 * @property includeUnavailable Includes disabled routes when true. Defaults to false; routes awaiting metadata remain visible.
 */
export type GetRoutesParameters = {
  environment?: BridgeEnvironment | undefined
  protocol?: BridgeProtocol | undefined
  sourceChainId?: string | undefined
  destinationChainId?: string | undefined
  symbol?: string | undefined
  includeUnavailable?: boolean | undefined
}

/**
 * Stores reviewed bridge chains, assets, and directional routes.
 *
 * @property version Caller-visible version used to pin and audit configuration.
 * @property chains Chain metadata referenced by assets.
 * @property assets Chain-specific assets referenced by routes.
 * @property routes Directional protocol routes.
 * @property sources Upstream registries and documentation used to build the snapshot.
 * @property getAssets Lists matching chain-specific assets without contacting a chain or wallet.
 * @property getRoutes Lists matching directional routes without contacting a chain or wallet.
 */
export type BridgeRegistry = {
  version: string
  chains: readonly ProtocolBridgeChain[]
  assets: readonly ProtocolBridgeAsset[]
  routes: readonly ProtocolBridgeRoute[]
  sources?: readonly string[] | undefined
  getAssets: (params?: GetAssetsParameters) => ProtocolBridgeAsset[]
  getRoutes: (params?: GetRoutesParameters) => ProtocolBridgeRoute[]
}

/** Identifies the signer or service responsible for a transfer step. */
export type BridgeStepExecutor = 'aleo-wallet' | 'evm-wallet' | 'solana-wallet' | 'protocol'

/** Identifies a resumable operation in a protocol transfer. */
export type BridgeExecutionStepKind =
  | 'approve'
  | 'deposit'
  | 'burn'
  | 'dispatch'
  | 'wait-attestation'
  | 'mint'
  | 'withdraw'
  | 'wait-delivery'
  | 'confirm-delivery'

/**
 * Describes one stage required to move an asset between two chains.
 *
 * @property key Stable step key within the plan.
 * @property kind Operation the executor performs.
 * @property chainId Chain on which the operation occurs, when applicable.
 * @property executor Wallet or protocol service responsible for the operation.
 * @property description Human-readable consequence of the step.
 * @property irreversible Whether submitting the step commits funds to the protocol flow.
 */
export type BridgeExecutionStep = {
  key: string
  kind: BridgeExecutionStepKind
  chainId?: string | undefined
  executor: BridgeStepExecutor
  description: string
  irreversible: boolean
}

/**
 * Describes a fee associated with a transfer plan.
 *
 * @property kind Fee category.
 * @property chainId Chain charging the fee.
 * @property assetId Asset used to pay the fee when known.
 * @property amount Decimal fee amount when available.
 * @property estimated Whether the amount can change before submission.
 */
export type BridgeFee = {
  kind: 'network' | 'protocol' | 'relayer'
  chainId: string
  assetId?: string | undefined
  amount?: string | undefined
  estimated: boolean
}

/** Selects public, record, or private Aleo delivery; Hyperlane supports public and private. */
export type AleoMintMode = 'public' | 'record' | 'private'

/**
 * Selects one chain-specific bridge asset without exposing registry route ids.
 *
 * @property chain Stable registry chain identifier.
 * @property asset Stable asset key within the selected chain.
 */
export type BridgeEndpoint = {
  chain: string
  asset: string
}

/**
 * Selects CCTP attestation speed and destination mint execution.
 * @property speed Attestation finality policy. Defaults to standard; fast incurs a live quoted protocol fee.
 * @property forwarding Whether Circle submits the destination mint. Defaults to true; false requires a funded destination signer.
 * @property maxFee Maximum total protocol and forwarding fee in decimal USDC. Quote resolves it when omitted and execution preserves that ceiling.
 * @example
 * const options: CctpOptions = { speed: 'fast', forwarding: true, maxFee: '0.10' }
 */
export type CctpOptions = {
  speed?: 'fast' | 'standard' | undefined
  forwarding?: boolean | undefined
  maxFee?: string | undefined
}

/**
 * Defines the endpoints, raw token amount, and recipient of a bridge transfer.
 *
 * @property hyperlane Optional wallet-issued address encoding for private inbound Hyperlane delivery. Omit for public delivery.
 * @property cctp Optional CCTP finality, forwarding, and fee ceiling; only valid for CCTP routes.
 * @property source Chain and asset debited by the transfer.
 * @property destination Chain and asset delivered by the transfer.
 * @property bridgeProtocol Optional protocol constraint. Omit when exactly one route matches the endpoints.
 * @property amount Decimal source amount in raw token units; excludes any xStock UI multiplier.
 * @property recipient Destination-chain recipient.
 * @property sender Optional source-chain sender used by future fee and approval planning.
 * @property mintMode Aleo mint transition selected for xReserve or Hyperlane delivery. Defaults to `private` when `hyperlane.addressEncoding` is supplied, otherwise `public`.
 * @property privateRecipient Deprecated alias for `mintMode: 'private'`. Defaults to false.
 * @property xstockShares Share input that `amount` was derived from, as returned on a plan by
 *   `quote` for a share amount. Omitted by default. When present it must reproduce `amount` exactly,
 *   and `execute` re-checks its multiplier before signing.
 *
 * @example
 * const params: PrepareParameters = { source: { chain: 'solana', asset: 'nvdax' }, destination: { chain: 'aleo', asset: 'nvdax' }, amount: '0.8', recipient }
 */
export type PrepareParameters = {
  hyperlane?: HyperlaneOptions | undefined
  xstockShares?: XstockShares | undefined
  cctp?: CctpOptions | undefined
  source: BridgeEndpoint
  destination: BridgeEndpoint
  bridgeProtocol?: BridgeProtocol | undefined
  amount: string
  recipient: string
  sender?: string | undefined
  mintMode?: AleoMintMode | undefined
  /** @deprecated Use `mintMode: 'private'`; retained for compatibility through the next major release. */
  privateRecipient?: boolean | undefined
}

/**
 * Records the route, assets, amount, recipient, and stages of a cross-chain transfer.
 *
 * This information can be quoted before any wallet authorization is requested
 * or funds move.
 *
 * @property hyperlane Optional wallet-issued address encoding for private inbound Hyperlane delivery. Omit for public delivery.
 * @property cctp Resolved CCTP options, retained for execution and recovery.
 * @property registryVersion Registry snapshot used to build the plan.
 * @property protocol Protocol responsible for delivery.
 * @property route Directional route selected by the caller.
 * @property sourceAsset Asset debited by the source transaction.
 * @property destinationAsset Asset delivered on the destination chain.
 * @property amountIn Decimal source amount.
 * @property amountOut Expected decimal destination amount when determinable without a live fee query.
 * @property recipient Destination-chain recipient.
 * @property sender Optional source-chain sender.
 * @property mintMode Aleo destination transition selected by the caller.
 * @property privateRecipient Whether the destination requests private Aleo delivery.
 * @property circle Circle-specific values produced while quoting. Carries the public commitment and its source so execution reuses the identity and validates store-managed identities before depositing. Absent from recovered plans.
 * @property circle.privateMintAddressCommitment Public 32-byte commitment reused by execution.
 * @property circle.privateMintIdentitySource Whether the quote reserved a store-managed identity or used an externally managed commitment. Store-managed identities must resolve in the store before execution; external ones need no store entry. Older plans without a source are treated as store-managed.
 * @property fees Known fee categories; amounts remain absent until protocol quoting is implemented.
 * @property steps Ordered operations required to complete the transfer.
 * @property xstockShares Present only when the amount was given in xStock shares: the original
 *   share input and the multiplier that sized `amountIn`. `execute` re-checks that multiplier
 *   against the authority before signing.
 * @property transferId Optional random 16-hex-character identifier minted by `quote` and restored by `recover`. Sent in the `X-Aleo-Bridge` header of Aleo reads so a Provable gateway can group one transfer's requests. Derived from no key, address, or amount. Absent from plans built by `prepare` alone.
 */
export type BridgePlan = {
  hyperlane?: HyperlaneOptions | undefined
  xstockShares?: XstockShares | undefined
  cctp?: CctpOptions | undefined
  circle?: {
    privateMintAddressCommitment?: string | undefined
    privateMintIdentitySource?: 'store' | 'external' | undefined
  } | undefined
  registryVersion: string
  protocol: BridgeProtocol
  route: ProtocolBridgeRoute
  sourceAsset: ProtocolBridgeAsset
  destinationAsset: ProtocolBridgeAsset
  amountIn: string
  amountOut?: string | undefined
  recipient: string
  sender?: string | undefined
  mintMode: AleoMintMode
  privateRecipient: boolean
  fees: BridgeFee[]
  steps: BridgeExecutionStep[]
  transferId?: string | undefined
}

/**
 * Records the public inputs needed to reconstruct a cross-chain transfer.
 *
 * Private keys, records, proofs, and private-mint nonces are deliberately
 * excluded so this value can be stored with transaction identifiers.
 *
 * @property hyperlane Optional wallet-issued address encoding for private inbound Hyperlane delivery. Omit for public delivery.
 * @property cctp Optional CCTP finality, forwarding, and fee ceiling; only valid for CCTP routes.
 * @property source Chain and asset debited by the transfer.
 * @property destination Chain and asset delivered by the transfer.
 * @property bridgeProtocol Resolved protocol selected during preparation.
 * @property amount Decimal source amount in raw token units; excludes any xStock UI multiplier.
 * @property recipient Destination-chain recipient.
 * @property sender Source-chain sender when the plan or executing wallet resolved one.
 * @property mintMode Aleo destination transition selected by the caller.
 * @property xstockShares Share input and multiplier that sized `amount`, present only for a
 *   transfer given in xStock shares. Omitted by default. `recover` restores it onto the plan so
 *   `resume` can confirm the multiplier before rebroadcasting a prepared transaction.
 * @example
 * const intent: BridgeIntent = { source: { chain: 'solana', asset: 'nvdax' }, destination: { chain: 'aleo', asset: 'nvdax' }, bridgeProtocol: 'hyperlane', amount: '0.8', recipient }
 */
export type BridgeIntent = {
  hyperlane?: HyperlaneOptions | undefined
  xstockShares?: XstockShares | undefined
  cctp?: CctpOptions | undefined
  source: BridgeEndpoint
  destination: BridgeEndpoint
  bridgeProtocol: BridgeProtocol
  amount: string
  recipient: string
  sender?: string | undefined
  mintMode?: AleoMintMode | undefined
}

/** Identifies the normalized lifecycle state of a protocol transfer. */
export type BridgeStatus =
  | 'PREPARED'
  | 'SOURCE_APPROVAL_PENDING'
  | 'SOURCE_SUBMISSION_PENDING'
  | 'SOURCE_CONFIRMING'
  | 'ATTESTATION_PENDING'
  | 'DESTINATION_ACTION_REQUIRED'
  | 'DELIVERY_PENDING'
  | 'DESTINATION_CONFIRMING'
  | 'COMPLETED'
  | 'FAILED'
  | 'EXPIRED'

/**
 * Describes the next caller-authorized bridge operation.
 *
 * @property kind Protocol operation ready for wallet submission.
 * @property chainId Registry chain on which the wallet will submit it.
 */
export type BridgeNextAction = {
  kind: 'xreserve-private-mint' | 'cctp-mint' | 'verulink-claim'
  chainId: string
}

/**
 * Captures protocol-neutral transfer progress and protocol-native state.
 *
 * @property id Stable transfer or message identifier.
 * @property protocol Protocol responsible for delivery.
 * @property status Normalized lifecycle state.
 * @property sourceTxId Source-chain transaction identifier when submitted.
 * @property destinationTxId Destination-chain transaction identifier when submitted.
 * @property messageId Hyperlane message identifier when applicable.
 * @property nextAction Caller-authorized operation available at the current status.
 * @property protocolState Protocol-native progress fields retained for diagnostics and resumption.
 */
export type BridgeReceipt = {
  id: string
  protocol: BridgeProtocol
  status: BridgeStatus
  sourceTxId?: string | undefined
  destinationTxId?: string | undefined
  messageId?: string | undefined
  nextAction?: BridgeNextAction | undefined
  protocolState: Readonly<Record<string, unknown>>
}

/**
 * Records prepared or submitted transaction data needed to recover a bridge transfer.
 *
 * The checkpoint excludes expanded registry objects, secrets, and protocol
 * response bodies, except serialized Aleo transactions that become public on
 * broadcast. The caller stores it only for interrupted-process recovery.
 *
 * @property version Serialization format version, currently `1`.
 * @property intent Public inputs used to reconstruct the runtime plan.
 * @property route Canonical route and registry version that bound execution.
 * @property transferId Optional request-grouping identifier carried from the quoted plan. Not a secret; omitted when the plan had none.
 * @property source Prepared or submitted source transactions.
 * @property source.approvalTransactionIds Source token approval transaction identifiers in submission order.
 * @property source.privateHyperlane Marks private outbound Hyperlane bytes so recovery cannot replace them with a public call. Omitted for other flows.
 * @property source.transactionId Irreversible source transfer transaction when submitted.
 * @property source.preparedTransaction Fully proved Aleo transaction retained before broadcast for idempotent recovery.
 * @property source.hookData Public xReserve hook committed by a submitted approval sequence.
 * @property source.privateMintAddressCommitment Public locally derived commitment carried by a private xReserve hook.
 * @property source.blockhash Solana blockhash that bounded the submitted source transaction.
 * @property source.lastValidBlockHeight Final Solana block height at which the source transaction can land.
 * @property destination Caller-authorized destination transaction when submitted.
 * @property source.replacedApprovalTransactionIds Original approval hashes explicitly superseded during CCTP recovery; retained for audit, not polled as active approvals.
 * @property destination.transactionId Destination-chain transaction identifier.
 * @property destination.preparedTransaction Fully proved Aleo destination transaction retained before broadcast for idempotent recovery.
 * @property deliveryVerification Destination balance snapshot used when the protocol explorer does not index Aleo origins.
 */
export type BridgeCheckpoint = {
  version: 1
  intent: BridgeIntent
  route: {
    id: string
    registryVersion: string
  }
  transferId?: string | undefined
  source?: {
    privateHyperlane?: true | undefined
    approvalTransactionIds?: readonly string[] | undefined
    replacedApprovalTransactionIds?: readonly string[] | undefined
    transactionId?: string | undefined
    hookData?: string | undefined
    privateMintAddressCommitment?: string | undefined
    blockhash?: string | undefined
    lastValidBlockHeight?: string | undefined
    preparedTransaction?: { transactionId: string; serializedTransaction: string } | undefined
  } | undefined
  destination?: {
    transactionId?: string | undefined
    preparedTransaction?: { transactionId: string; serializedTransaction: string } | undefined
  } | undefined
  deliveryVerification?: {
    balanceBeforeAtomic: string
    expectedIncreaseAtomic: string
  } | undefined
}

/**
 * Identifies the operation available after bridge progress is reconstructed.
 *
 * `wait` requires only reads, while `resume` and `complete` mark explicit
 * wallet authorization boundaries.
 */
export type BridgeProgressNext = 'wait' | 'resume' | 'complete' | 'done' | 'failed'

type BridgeProgressState = {
  plan: BridgePlan
  receipt: BridgeReceipt
}

/**
 * Carries reconstructed runtime state and tells the caller what can happen next.
 *
 * @property next Read-only observation, source resumption, destination completion, or terminal outcome.
 * @property plan Runtime plan rebuilt from the checkpoint's public intent.
 * @property receipt Latest protocol-neutral lifecycle receipt.
 * @property error Failure description when `next` is `failed`.
 */
export type BridgeProgress =
  | (BridgeProgressState & { next: 'wait' })
  | (BridgeProgressState & { next: 'resume' })
  | (BridgeProgressState & { next: 'complete' })
  | (BridgeProgressState & { next: 'done' })
  | (BridgeProgressState & { next: 'failed', error: string })
