/**
 * @provablehq/veil-aleo-sdk
 *
 * Loads `@provablehq/sdk` for a specific Aleo network and exposes the SDK's
 * functionality bound to that network's setup parameters.
 *
 * Usage:
 *   import { loadNetwork } from '@provablehq/veil-aleo-sdk'
 *   import { http } from '@provablehq/veil-core'
 *
 *   const aleo = await loadNetwork('mainnet')
 *
 *   const account = aleo.privateKeyToAccount('APrivateKey1...')
 *   const { publicClient, walletClient } = aleo.createAleoClient({
 *     privateKey: 'APrivateKey1...',
 *     networkUrl: 'https://edge.provable.com/api/v2',
 *   })
 *
 * Switching networks: load a new handle. Existing accounts remain valid —
 * Aleo private keys, view keys, and addresses are network-agnostic.
 */

import { loadNetwork as loadSdk } from '@provablehq/sdk/dynamic.js'
import {
  Account,
  AleoKeyProvider,
  Program,
  ProgramManager,
  RecordCiphertext as StaticRecordCiphertext,
  ViewKey as StaticViewKey,
  getOrInitConsensusVersionTestHeights,
} from '@provablehq/sdk'
import { DEVNODE_PRIVATE_KEY, DEVNODE_ADDR } from '@provablehq/veil-aleo-devnode'
export { DEVNODE_PRIVATE_KEY, DEVNODE_ADDR }
import type { PaymentRecipientResolver } from '@provablehq/veil-core'
import type { LocalAccount } from '@provablehq/veil-core'
import type { RecordManagementConfig, ProvingConfig, EstimateExecutionFeeOptions, GenerateFreezelistProofParameters, BuildTransactionOptions, BuildDeploymentOptions, SimulateOptions, ExecuteOptions, RawSimulateResult, RawExecuteResult, Transaction } from '@provablehq/veil-core'
import { generateFreezelistProof } from './freezelist.js'
import type { OwnedRecord, RecordProvider, StandaloneRecordScanner, RequestRecordsParameters } from '@provablehq/veil-core'
import type { Network, PublicClient, WalletClient } from '@provablehq/veil-core'
import {
  createPublicClient,
  createWalletClient,
  http,
  isProvableHost,
  BaseError,
  ProvingError,
  ConfigurationError,
  classifyBroadcastError,
  classifyProvingError,
  waitForConfirmation,
  extractTransitions,
} from '@provablehq/veil-core'
import type { Decryptor } from '@provablehq/veil-core'
import { buildOwnedFilter } from './utils/rss.js'
import { generateMnemonic, mnemonicToHDKey, type AleoDerivationId } from './mnemonic.js'
import { privateKeyToAccount } from './account.js'
import {
  createProvableSession,
  memoryCredentialStore,
  provableApiActions,
  type ProvableCredentialStore,
  type ProvableKeyedAuth,
  type ProvableSession,
  type ProvableWalletClient,
  type ProvingConfigWithSession,
} from './provableApi.js'

export {
  registerProvableApi,
  createProvableSession,
  memoryCredentialStore,
  authenticateProvableApi,
  provableApiActions,
  type ProvableApiCredentials,
  type ProvableKeyedAuth,
  type ProvableCredentialStore,
  type ProvableJwt,
  type ProvableSession,
  type ProvableSessionConsumers,
  type ProvableWalletClient,
  type ProvingConfigWithSession,
  type RegisterProvableApiParameters,
  type CreateProvableSessionOptions,
  type AuthenticateProvableApiParameters,
  type AuthenticateProvableApiReturnType,
  type ProvableApiActions,
} from './provableApi.js'

export { privateKeyToAccount }

export * from './paymentRecipient.js'
export * from './paymentRecipientResolver.js'
import { createPaymentRecipientResolver } from './paymentRecipientResolver.js'

export {
  BLS12377HDKey,
  generateMnemonic,
  validateMnemonic,
  validateWord,
  mnemonicToSeed,
  mnemonicToHDKey,
  STANDARD_PATH,
  LEGACY_PATH,
  type AleoDerivationId,
} from './mnemonic.js'

/** Networks supported by `@provablehq/sdk/dynamic.js`. */
export type SupportedNetwork = 'mainnet' | 'testnet'

/**
 * Base URL of Provable's hosted delegated proving service.
 *
 * The default `proverUrl` for `mode: 'delegated'`. A base, so the active network
 * is appended — which is what lets `switchChain` re-target proving. Served by
 * the edge gateway, which needs no credentials; a provisioned key is optional.
 */
export const DEFAULT_PROVER_URL = 'https://edge.provable.com/api/prove'

/**
 * Base URL of Provable's hosted Record Scanner Service.
 *
 * The default `url` for both scanner factories. A base — the SDK appends the
 * network segment, which is what lets a scanner follow `switchChain`. Served by
 * the edge gateway, which needs no credentials; a provisioned key is optional.
 */
export const DEFAULT_SCANNER_URL = 'https://edge.provable.com/api/scanner'

/**
 * Base URL of Provable's hosted Aleo node API.
 *
 * The default `networkUrl` for `createAleoClient`. A base — the transport
 * appends the network segment, so `switchChain` re-targets reads and
 * broadcasts. Served by the edge gateway, which needs no credentials.
 */
export const DEFAULT_NETWORK_URL = 'https://edge.provable.com/api/v2'

/** The default gateway. Unauthenticated, with no `/jwts` route to mint at. */
const EDGE_GATEWAY = 'https://edge.provable.com/api'

/**
 * Picks the legacy gateway root that mints JWTs for the service URLs a caller configured.
 *
 * Only the prover and scanner URLs count, since those are the services that
 * consume the token; a node URL says nothing about JWTs. The first URL that is
 * not on the default gateway names the root as its origin, the same place the
 * Provable SDK mints: a caller who points proving at
 * `https://api.provable.com/prove` mints at `https://api.provable.com/jwts`.
 * Every URL on the default gateway means there is nothing to mint at, so the
 * result is `undefined`.
 */
function legacyMintRoot(...targets: Array<string | undefined>): string | undefined {
  for (const target of targets) {
    if (!target || target.startsWith(EDGE_GATEWAY)) continue
    try {
      return new URL(target).origin
    } catch {
      continue
    }
  }
  return undefined
}

/**
 * Resolves the session that carries a bare consumer pair.
 *
 * A pair left to the Provable SDK would mint at the prover or scanner origin,
 * which the default gateway does not serve. A veil session holds it instead:
 * aimed at a legacy gateway it mints there and injects the token, aimed at the
 * default gateway it is inert. Keyed auth needs no session, and a
 * caller-supplied session wins.
 */
function sessionForCredentials(
  options: {
    session?: ProvableSession
    auth?: ProvableKeyedAuth
    apiKey?: string
    consumerId?: string
  },
  ...targets: Array<string | undefined>
): ProvableSession | undefined {
  if (options.auth) return undefined
  if (options.session) return options.session
  if (options.apiKey && options.consumerId) {
    return createProvableSession({
      credentials: { consumerId: options.consumerId, apiKey: options.apiKey },
      baseUrl: legacyMintRoot(...targets),
    })
  }
  return undefined
}

// `loadSdk('testnet')` and `loadSdk('mainnet')` return modules whose runtime
// classes have the same shape. The narrowed-to-testnet type is used as the
// canonical handle to avoid TS's union-of-modules confusion.
type SdkModule = Awaited<ReturnType<typeof loadSdk<'testnet'>>>

/**
 * A network-bound SDK handle. All functions on this handle use the binary
 * set loaded for the named network.
 *
 * Most key/account operations (`privateKeyToAccount`, `mnemonicToAccount`,
 * `generateAccount`, `decryptRecord`, `verifySignature`) are mathematically
 * network-agnostic — the same private key (or mnemonic) derives the same
 * address and view key regardless of which network's binary was loaded.
 * Proving and program operations (`createProvingConfig`, `createAleoClient`,
 * scanners) are network-bound.
 */
export interface AleoSdk {
  /**
   * Generates and validates an exclusion witness without network access or signing.
   * @param options Subject, published tree, and expected on-chain root.
   * @returns An encoded `[MerkleProof; 2]` transaction input.
   * @throws When the subject is frozen or the tree does not prove the expected root.
   * @example
   * const proof = await sdk.generateFreezelistProof({ address, tree, root })
   */
  generateFreezelistProof(options: GenerateFreezelistProofParameters): Promise<string>
  /** The network this handle is bound to. */
  readonly network: SupportedNetwork

  /** Creates a `LocalAccount` from an Aleo private key. */
  privateKeyToAccount(privateKey: string): LocalAccount<'privateKey'>

  /**
   * Creates a `LocalAccount` from a BIP39 mnemonic phrase using Aleo's
   * BLS12-377 HD derivation (matches Shield wallet derivation).
   *
   * Defaults to the SLIP-0044 Aleo coin type path `m/44'/683'`, account
   * index 0. Pass `derivation: 'legacy'` to use the pre-registration path
   * `m/44'/0'` for compatibility with older wallets.
   */
  mnemonicToAccount(
    mnemonic: string,
    options?: { index?: number; derivation?: AleoDerivationId },
  ): LocalAccount<'mnemonic'>

  /**
   * Generates a fresh BIP39 mnemonic and derives its Aleo account in one call.
   * Pure and local — no network access. The caller MUST persist the returned
   * mnemonic; it is the only way to re-derive the account.
   *
   * @param options.strength Entropy bits: 128 (12 words, default) or 256 (24 words).
   * @param options.index Account index on the derivation path. Defaults to 0.
   * @param options.derivation Derivation path id. Defaults to `'standard'`
   *   (`m/44'/683'`); pass `'legacy'` for pre-registration `m/44'/0'` wallets.
   * @returns The generated mnemonic and the account derived from it.
   *
   * @example
   * const { mnemonic, account } = aleo.generateMnemonicAccount()
   * // store `mnemonic` safely; `account.address` is ready to use
   */
  generateMnemonicAccount(options?: {
    strength?: 128 | 256
    index?: number
    derivation?: AleoDerivationId
  }): { mnemonic: string; account: LocalAccount<'mnemonic'> }

  /** Creates a new random Aleo account. */
  generateAccount(): LocalAccount<'privateKey'>

  /** Decrypts a record ciphertext using a view key. */
  decryptRecord(viewKey: string, ciphertext: string): string

  /** Verifies a signature against a message and address. */
  verifySignature(address: string, message: Uint8Array, signature: string): boolean

  /** Creates an `AleoNetworkClient` for direct SDK access. */
  createNetworkClient(url: string): InstanceType<SdkModule['AleoNetworkClient']>

  /**
   * Creates a `ProvingConfig` for `createWalletClient({ proving })`.
   *
   * @param options.proverUrl Base URL of the delegated proving service — the
   *   network segment is appended, so do not include it. That is what lets
   *   `switchChain` re-target proving instead of leaving it on the network the
   *   client started from. A base that already ends in `/mainnet` or `/testnet`
   *   is re-targeted rather than doubled. Defaults to
   *   {@link DEFAULT_PROVER_URL} under `mode: 'delegated'`; unused under
   *   `mode: 'local'`, which reaches no prover.
   * @param options.consumerId Optional consumer id for the legacy JWT model.
   *   With `apiKey` it forms the pair a session mints JWTs from when
   *   `proverUrl` names a legacy gateway such as
   *   `https://api.provable.com/prove`. On the default gateway the pair is
   *   carried and nothing mints. Omit both for the default gateway.
   * @param options.apiKey Optional API key paired with `consumerId`. For a
   *   provisioned gateway key use `auth` instead.
   * @param options.session Optional Provable API session. When present the
   *   configuration authenticates from it and withholds `apiKey`/`consumerId`
   *   from the prover client, so one party mints JWTs. The session is attached
   *   to the returned configuration, which is what lets
   *   `authenticateProvableApi` find it on a client.
   * @param options.auth Optional provisioned-key auth for the edge gateway.
   *   Every proving request carries the key verbatim; nothing registers or
   *   mints, and a 401 is terminal. Mutually exclusive with `session`,
   *   `apiKey`, and `consumerId` — combining them throws.
   */
  createProvingConfig(options: {
    mode: 'delegated' | 'local'
    networkUrl: string
    proverUrl?: string
    apiKey?: string
    consumerId?: string
    account?: LocalAccount<'privateKey'>
    confirmationTimeout?: number
    useFeeMaster?: boolean
    session?: ProvableSession
    auth?: ProvableKeyedAuth
  }): ProvingConfigWithSession

  /**
   * Creates a record scanner backed by Provable's Record Scanner Service.
   *
   * The first `requestRecords` call registers the account's view key with the
   * service (a network round-trip) to obtain the UUID scanning requires;
   * subsequent calls reuse it. `setAccount` resets the registration.
   *
   * The provider implements `switchNetwork`, so a wallet client carrying it
   * re-targets record scanning when `switchChain` runs — the scanner rebuilds
   * against the new network and re-registers lazily on the next scan.
   *
   * @param options.url Base URL of the service (the SDK appends the network
   *   segment — do not include it). Defaults to {@link DEFAULT_SCANNER_URL}.
   * @param options.consumerId Optional consumer id for the legacy JWT model.
   *   With `apiKey` it forms the pair a session mints JWTs from when `url`
   *   names a legacy gateway such as `https://api.provable.com/scanner`. On
   *   the default gateway the pair is carried and nothing mints. Required
   *   alongside `apiKey`, since a lone key is ambiguous with a provisioned
   *   key. Omit both for the default gateway.
   * @param options.apiKey Optional API key paired with `consumerId`. For a
   *   provisioned gateway key use `auth` instead.
   * @param options.session Optional Provable API session to authenticate from,
   *   shared with delegated proving. `createAleoClient` supplies its own
   *   session through `setSession` on the returned provider, so a caller who
   *   passes the scanner to that factory does not need this.
   * @param options.waitForSync Waits for scanner synchronization before each page. Defaults to false.
   * @param options.syncTimeoutMs Synchronization timeout in milliseconds. Defaults to 300000.
   * @param options.startBlock Optional block height to begin scanning from at
   *   registration. Defaults to 0 (full history).
   * @param options.auth Optional provisioned-key auth for the edge gateway.
   *   Every scan carries the key verbatim; nothing registers or mints, and a
   *   401 is terminal. Mutually exclusive with `session`, `apiKey`, and
   *   `consumerId` — combining them throws.
   * @returns The provider, plus `setSession` and `setAuth` for a factory to
   *   share one credential source across proving and scanning after
   *   construction, and `url`, the base the scanner targets, so the factory
   *   can tell whether a legacy gateway is in play.
   */
  createRemoteScanner(options?: {
    waitForSync?: boolean
    syncTimeoutMs?: number
    url?: string
    consumerId?: string
    apiKey?: string
    session?: ProvableSession
    startBlock?: number
    auth?: ProvableKeyedAuth
  }): RecordProvider & {
    url: string
    setSession: (session: ProvableSession) => void
    setAuth: (auth: ProvableKeyedAuth) => void
  }

  /**
   * Creates a standalone record scanner with an explicit view key.
   *
   * Like {@link createRemoteScanner}, the first `requestRecords` registers the
   * view key with the service (a network round-trip) to obtain the scanning UUID.
   *
   * @param options.url Base URL of the service (the SDK appends the network
   *   segment). Defaults to {@link DEFAULT_SCANNER_URL}.
   * @param options.consumerId Optional consumer id from the retired consumer
   *   model. Accepted so existing configuration keeps loading; the gateway
   *   needs no consumer, so nothing is sent or minted from it. Required
   *   alongside `apiKey`, since a lone key is ambiguous with a provisioned key.
   * @param options.viewKey The view key (`AViewKey1…`) to scan and decrypt with.
   * @param options.apiKey Optional API key paired with `consumerId`. For a
   *   provisioned gateway key use `auth` instead.
   * @param options.session Optional Provable API session to authenticate from.
   *   Supplied at construction only — a standalone scanner is not pluggable
   *   into a wallet client, so nothing shares a session with it later.
   * @param options.startBlock Optional block height to begin scanning from at
   *   registration. Defaults to 0 (full history).
   * @param options.auth Optional provisioned-key auth for the edge gateway.
   *   Every scan carries the key verbatim; nothing registers or mints, and a
   *   401 is terminal. Mutually exclusive with `session`, `apiKey`, and
   *   `consumerId` — combining them throws.
   */
  createStandaloneScanner(options: {
    url?: string
    consumerId?: string
    viewKey: string
    apiKey?: string
    session?: ProvableSession
    startBlock?: number
    auth?: ProvableKeyedAuth
  }): StandaloneRecordScanner

  /**
   * Creates a fully-wired Aleo client from a private key.
   *
   * Targets the Provable gateway, which needs no credentials: with nothing but
   * the private key the client reads and broadcasts through the hosted node,
   * proves through the hosted delegated prover with the FeeMaster paying fees,
   * and scans records through the hosted scanner. Every one of those is an
   * option for a self-hosted or legacy service. A consumer pair together with
   * legacy URLs (`https://api.provable.com/...`) selects the legacy JWT model,
   * with one session minting for proving and scanning; a provisioned gateway
   * key goes through `auth`.
   *
   * @param options.networkUrl Base URL of the Aleo node both clients read from
   *   and broadcast to, without the network segment. Defaults to
   *   {@link DEFAULT_NETWORK_URL}; pass an override for a self-hosted node or
   *   a devnode.
   * @param options.provingMode Where proofs are produced. Defaults to
   *   `'delegated'`; `'local'` proves in-process and reaches no prover.
   * @param options.useFeeMaster Whether the delegated prover pays the fee from
   *   its FeeMaster account instead of the caller's public credits. Defaults
   *   to true, so a faucet-funded account with no public credits can write.
   *   Pass false when the account funds its own fees. Only meaningful under
   *   delegated proving.
   * @param options.recordManagement Optional shared record reservations and recovery.
   *   Defaults to disabled. Set enabled: true to reserve inputs during writes
   *   and track unfinished transactions.
   * @param options.records Record provider behind `requestRecords`. Defaults
   *   to `createRemoteScanner()` against the hosted scanner; pass a scanner
   *   built with a custom `url` or any `RecordProvider` to override.
   * @param options.apiKey Optional API key for the legacy JWT model. Paired
   *   with `consumerId`, it seeds the session that mints JWTs at the legacy
   *   gateway `proverUrl` or the scanner's `url` names. On the default gateway
   *   the pair is carried and nothing mints.
   * @param options.consumerId Optional consumer id for the legacy JWT model.
   * @param options.proverUrl Base URL of the delegated proving service — the
   *   network segment is appended, so do not include it. That is what lets
   *   `switchChain` re-target proving. Defaults to {@link DEFAULT_PROVER_URL},
   *   since `provingMode` itself defaults to `'delegated'`; pass an override for
   *   a self-hosted prover.
   * @param options.confirmationTimeout Milliseconds to wait for a submitted
   *   transaction to confirm. Defaults to 60_000 (one minute), which covers a
   *   healthy confirmation with room to spare; a transaction still absent after
   *   that is more often one the node never included than one about to land.
   *   Raise it for a congested network or a multi-transition call that takes
   *   longer to include, rather than treating a slow confirmation as a failure.
   * @param options.username Ignored. Nothing registers anymore; accepted so
   *   existing calls compile.
   * @param options.credentialStore Optional store holding a consumer pair for
   *   the legacy JWT model. Read once and never written. Defaults to
   *   `memoryCredentialStore()`. A client left fully unconfigured does not
   *   share its session with `records`, so a scanner aimed at the gateway stays
   *   exactly as it was built.
   * @param options.session Optional pre-built session, for a caller that owns
   *   one already. Takes precedence over the credential options.
   * @param options.auth Optional provisioned key for the gateway. Selects the
   *   keyed model for the whole client: proving and scanning carry the key on
   *   every request and no session exists. Mutually exclusive with every
   *   consumer option (`apiKey`, `consumerId`, `username`, `credentialStore`,
   *   `session`) — gateway keys are handed out by an operator, not registered.
   * @param options.paymentRecipients Optional recipient resolver. Defaults to SDK validation and native credits delivery rules; configure a reviewed classifier for other deployments.
   * @returns A public client, a wallet client carrying
   *   `authenticateProvableApi`, and the account.
   *
   * @example
   * const { walletClient } = aleo.createAleoClient({ privateKey })
   * const txId = await walletClient.writeContract({ program, function: 'transfer_public', inputs })
   */
  createAleoClient(options: {
    paymentRecipients?: PaymentRecipientResolver
    recordManagement?: RecordManagementConfig
    privateKey: string
    networkUrl?: string
    provingMode?: 'delegated' | 'local'
    proverUrl?: string
    apiKey?: string
    consumerId?: string
    useFeeMaster?: boolean
    confirmationTimeout?: number
    username?: string | (() => string)
    credentialStore?: ProvableCredentialStore
    session?: ProvableSession
    auth?: ProvableKeyedAuth
    /**
     * Record provider for `requestRecords`. Defaults to
     * `aleo.createRemoteScanner()` against the hosted scanner; pass a scanner
     * with a custom `url` or any custom `RecordProvider` to override.
     */
    records?: RecordProvider & {
      url?: string
      setSession?: (session: ProvableSession) => void
      setAuth?: (auth: ProvableKeyedAuth) => void
    }
  }): {
    publicClient: PublicClient
    walletClient: ProvableWalletClient
    account: LocalAccount<'privateKey'>
  }
}

/**
 * Loads `@provablehq/sdk` for the named network and returns a network-bound
 * handle. The SDK module cache memoizes the load — calling twice for the
 * same network returns the same binary set without re-instantiating.
 */
export async function loadNetwork(name: SupportedNetwork): Promise<AleoSdk> {
  const sdk = (await loadSdk(name)) as SdkModule
  silenceSdkLogs(sdk)
  return buildSdk(name, sdk)
}

/**
 * Silences `@provablehq/sdk`'s own console output on a freshly loaded module.
 *
 * The SDK writes failed requests and retries straight to the console, so a record
 * scan that recovers after a transient 401 still prints one line per attempt.
 * Those lines are not errors — Veil reports failure by throwing, and every retry
 * that mattered is already reflected in what the call returns — but they read as
 * failure to anyone watching a script run, and they cannot be attributed to a
 * caller. Called on every load, including a network switch, because the log level
 * is per-module rather than process-wide.
 *
 * @param sdk A module returned by `@provablehq/sdk/dynamic.js`.
 */
function silenceSdkLogs(sdk: SdkModule): void {
  // Feature-detected rather than called directly: the export is absent from
  // older pins, and a missing logger must not fail the load.
  const { setLogLevel } = sdk as unknown as { setLogLevel?: (level: 'silent') => void }
  setLogLevel?.('silent')
}

/**
 * Estimates an execution's base fee after resolving dynamic program imports.
 * Reads program sources through the configured SDK network client without proving or submitting.
 * @param manager SDK manager bound to the selected network.
 * @param params Function and optional sources or dynamic import names.
 * @returns Base fee in microcredits, excluding the caller's priority fee.
 * @throws When program discovery or fee estimation fails.
 * @example
 * const fee = await estimateBaseFee(manager, { programName: 'credits.aleo', functionName: 'join' })
 */
async function estimateBaseFee(manager: InstanceType<SdkModule['ProgramManager']>, params: EstimateExecutionFeeOptions): Promise<bigint> {
  let imports: Awaited<ReturnType<typeof manager.networkClient.getProgramImports>> | undefined
  if (Array.isArray(params.imports)) {
    imports = {}
    // Include each dynamic target and its static dependencies in the estimate,
    // matching the sources later handed to execution or delegated proving.
    for (const name of params.imports) {
      const source = await manager.networkClient.getProgram(name)
      Object.assign(imports, await manager.networkClient.getProgramImports(source), { [name]: source })
    }
  } else imports = params.imports
  return manager.estimateExecutionFee({ programName: params.programName, functionName: params.functionName,
    program: params.programSource, imports })
}

function buildSdk(initialNetwork: SupportedNetwork, initialSdk: SdkModule): AleoSdk {
  // Mutable handle so `createProvingConfig().switchNetwork()` can swap the
  // underlying binary set without rebuilding the wallet client.
  let currentSdk: SdkModule = initialSdk
  const network = initialNetwork
  const {
    Account,
    PrivateKey,
    Signature,
    Address,
    ViewKey,
    AleoNetworkClient,
    RecordScanner,
    RecordCiphertext,
  } = initialSdk



  function mnemonicToAccount(
    mnemonic: string,
    options?: { index?: number; derivation?: AleoDerivationId },
  ): LocalAccount<'mnemonic'> {
    const hd = mnemonicToHDKey(mnemonic, options)
    // wasm-bindgen exports the snake_case name; it is not a typo.
    const privateKey = (PrivateKey as unknown as {
      from_seed_unchecked: (seed: Uint8Array) => InstanceType<SdkModule['PrivateKey']>
    }).from_seed_unchecked(hd.key).to_string()
    return { ...privateKeyToAccount(privateKey), source: 'mnemonic' }
  }

  function generateMnemonicAccount(options?: {
    strength?: 128 | 256
    index?: number
    derivation?: AleoDerivationId
  }): { mnemonic: string; account: LocalAccount<'mnemonic'> } {
    const mnemonic = generateMnemonic(options?.strength ?? 128)
    const { strength: _strength, ...derivationOptions } = options ?? {}
    return { mnemonic, account: mnemonicToAccount(mnemonic, derivationOptions) }
  }

  function generateAccount(): LocalAccount<'privateKey'> {
    const sdkAccount = new Account()
    return privateKeyToAccount(sdkAccount.privateKey().to_string())
  }

  function decryptRecord(viewKeyString: string, ciphertext: string): string {
    return ViewKey.from_string(viewKeyString).decrypt(ciphertext)
  }

  function verifySignature(
    addressString: string,
    message: Uint8Array,
    signatureString: string,
  ): boolean {
    const sig = Signature.from_string(signatureString)
    const addr = Address.from_string(addressString)
    return sig.verify(addr, message)
  }

  function createNetworkClient(url: string): InstanceType<SdkModule['AleoNetworkClient']> {
    return new AleoNetworkClient(url)
  }

  function createProvingConfig(options: {
    mode: 'delegated' | 'local'
    networkUrl: string
    proverUrl?: string
    apiKey?: string
    consumerId?: string
    account?: LocalAccount<'privateKey'>
    /** Timeout in ms for waiting for transaction confirmation (default: 60_000 = 1 min) */
    confirmationTimeout?: number
    /**
     * The delegated prover pays the transaction fee from its FeeMaster
     * account instead of the caller's public credits. Only meaningful with
     * `mode: 'delegated'`; requires the prover service to allow it for the
     * consumer. Defaults to false because support is a service-side capability;
     * set true only after the prover operator enables it for the caller.
     */
    useFeeMaster?: boolean
    /**
     * Provable API session to authenticate delegated proving with. When
     * present it is the only party minting JWTs — `apiKey` and `consumerId`
     * are withheld from the prover client so the SDK never mints in parallel.
     */
    session?: ProvableSession
    auth?: ProvableKeyedAuth
  }): ProvingConfigWithSession {
    assertKeyedAuthAlone(options.auth, {
      session: options.session,
      apiKey: options.apiKey,
      consumerId: options.consumerId,
    })
    // Each call reads from currentSdk so switchNetwork can swap the binary set
    // without rebuilding the wallet client.
    let networkUrl = options.networkUrl
    let keyProvider = new currentSdk.AleoKeyProvider()
    keyProvider.useCache(true)
    const session = sessionForCredentials(options, options.proverUrl)
    session?.attach('proving')

    // Tracked per configuration rather than read from the handle: the handle's
    // `network` names the binaries it loaded, and confirmation polling has to
    // follow this client's current chain instead.
    let configNetwork: SupportedNetwork = network

    /**
     * Resolves the prover endpoint for the network in force.
     *
     * `proverUrl` is a base — the network segment is appended here, the same way
     * the record scanner's base URL works — so a client that switches chains
     * reaches the right prover without rebuilding. A base that already ends in a
     * network segment is accepted and re-targeted rather than doubled, so a
     * caller who passes the fully-qualified URL still switches correctly.
     */
    const resolveProverUrl = (): string | undefined => {
      // Delegated proving has one obvious endpoint, so it defaults rather than
      // failing on the first write. Local proving reaches no prover at all.
      const configured =
        options.proverUrl ?? (options.mode === 'delegated' ? DEFAULT_PROVER_URL : undefined)
      if (!configured) return undefined
      const base = configured.replace(/\/+$/, '').replace(/\/(mainnet|testnet)$/, '')
      return `${base}/${configNetwork}`
    }

    return {
      mode: options.mode,
      // A getter, not a snapshot: the network segment moves with `switchChain`,
      // and a fixed string here would report the network this config started on
      // long after it left.
      get url() {
        return resolveProverUrl()
      },
      // Carried for `authenticateProvableApi` to find on a client. Core never
      // reads binding-specific fields on a proving config — `url` and `apiKey`
      // already travel the same way.
      session,
      keyedAuth: options.auth,
      generateFreezelistProof: (params) => generateFreezelistProof(currentSdk, params),

      estimateExecutionFee: (params) => estimateBaseFee(new currentSdk.ProgramManager(networkUrl, keyProvider, undefined), params),

      buildTransaction: async (txOptions: BuildTransactionOptions) => {
        const programManager = new currentSdk.ProgramManager(
          networkUrl,
          keyProvider,
          undefined,
        )

        if (options.account) {
          const sdkAccount = new currentSdk.Account({ privateKey: options.account.privateKey })
          programManager.setAccount(sdkAccount)
        }

        if (isProvableHost(networkUrl)) {
          for (const [name, value] of Object.entries(txOptions.clientHeaders ?? {})) programManager.setHeader(name, value)
        }

        // The user-facing API takes dynamic-dispatch import names (`string[]`);
        // the SDK needs a name → source map covering BOTH the program's static
        // imports (declared in the `import` block) and the user's dynamic ones.
        // Auto-discover static imports first, then add the user-provided
        // dynamic ones on top. The SDK's ProgramImports values can be string
        // or Program; its return type is mirrored instead of reconstructed.
        type SdkProgramImports = Awaited<
          ReturnType<InstanceType<SdkModule['AleoNetworkClient']>['getProgramImports']>
        >
        let resolvedImports: SdkProgramImports | undefined
        if (txOptions.imports && txOptions.imports.length > 0) {
          const programSource = await programManager.networkClient.getProgram(txOptions.programName)
          const staticImports = await programManager.networkClient.getProgramImports(programSource)
          const merged: SdkProgramImports = { ...staticImports }
          // Include the token program's own imports as well as its source;
          // routed joins need both to produce a proof.
          for (const name of txOptions.imports) {
            const dynamicSource = await programManager.networkClient.getProgram(name)
            Object.assign(merged, await programManager.networkClient.getProgramImports(dynamicSource))
            merged[name] = dynamicSource
          }
          resolvedImports = merged
        }

        if (options.mode === 'delegated') {
          const proverUrl = resolveProverUrl()
          if (!proverUrl) {
            throw new ConfigurationError(
              'Delegated execution requires proverUrl. Pass proverUrl to createProvingConfig or createAleoClient.',
            )
          }

          try {
            const provingRequest = await programManager.provingRequest({
              programName: txOptions.programName,
              functionName: txOptions.functionName,
              priorityFee: 0,
              privateFee: txOptions.privateFee ?? false,
              ...(txOptions.feeRecord ? { feeRecord: txOptions.feeRecord } : {}),
              inputs: txOptions.inputs,
              ...(resolvedImports ? { programImports: resolvedImports } : {}),
              broadcast: false,
              useFeeMaster: txOptions.feeRecord ? false : options.useFeeMaster ?? false,
            })
            await txOptions.onProgress?.({ type: 'request-built' })

            const dpsClient = new AleoNetworkClient(proverUrl)
            if (isProvableHost(proverUrl)) {
              for (const [name, value] of Object.entries(txOptions.clientHeaders ?? {})) dpsClient.setHeader(name, value)
            }
            const auth = async (forceRefresh: boolean) => {
              if (options.auth) return { auth: options.auth }
              if (session) return { jwtData: await session.getJwt({ forceRefresh }) }
              return { apiKey: options.apiKey, consumerId: options.consumerId }
            }

            await txOptions.onProgress?.({ type: 'prover-submitted' })
            let credentials = await auth(false)
            let result = await dpsClient.submitProvingRequestSafe({
              provingRequest,
              url: proverUrl,
              ...credentials,
            })
            if (!result.ok && (result.status === 401 || result.status === 403) && session) {
              credentials = await auth(true)
              result = await dpsClient.submitProvingRequestSafe({
                provingRequest,
                url: proverUrl,
                ...credentials,
              })
            }
            if (!result.ok) {
              throw new ProvingError({
                message: `Delegated proving failed (HTTP ${result.status}): ${result.error?.message ?? 'unknown error'}`,
                statusCode: result.status,
              })
            }
            const transaction = result.data.transaction
            if (!transaction?.id) {
              throw new ConfigurationError(
                'DPS response did not contain a transaction ID — check prover service configuration.',
              )
            }
            await txOptions.onProgress?.({
              type: 'prover-returned',
              transactionId: transaction.id,
            })
            return transaction as Transaction
          } catch (error) {
            if (error instanceof BaseError) throw error
            throw classifyProvingError(error)
          }
        }

        const tx = await programManager.buildExecutionTransaction({
          programName: txOptions.programName,
          functionName: txOptions.functionName,
          priorityFee: 0,
          privateFee: txOptions.privateFee ?? false,
          ...(txOptions.feeRecord ? { feeRecord: txOptions.feeRecord } : {}),
          inputs: txOptions.inputs,
          ...(resolvedImports ? { imports: resolvedImports } : {}),
        })

        return JSON.parse(tx.toString())
      },

      buildDeployment: async (deployOptions: BuildDeploymentOptions) => {
        const programManager = new currentSdk.ProgramManager(
          networkUrl,
          keyProvider,
          undefined,
        )

        if (options.account) {
          const sdkAccount = new currentSdk.Account({ privateKey: options.account.privateKey })
          programManager.setAccount(sdkAccount)
        }

        const tx = await programManager.buildDeploymentTransaction(
          deployOptions.program,
          0,
          deployOptions.privateFee ?? false,
        )

        return JSON.parse(tx.toString())
      },

      simulate: async (simOptions: SimulateOptions): Promise<RawSimulateResult> => {
        const programManager = new currentSdk.ProgramManager(networkUrl, keyProvider, undefined)
        if (options.account) {
          programManager.setAccount(new currentSdk.Account({ privateKey: options.account.privateKey }))
        }

        // Self-custody decryptor: same view-key-based decryptor as the execute path.
        const accountViewKey = options.account ? ViewKey.from_string(options.account.viewKey) : undefined
        const decryptor: Decryptor | undefined = accountViewKey
          ? (ciphertext: string) => {
              const ct = RecordCiphertext.fromString(ciphertext)
              return ct.isOwner(accountViewKey) ? ct.decrypt(accountViewKey).toString() : null
            }
          : undefined

        // `buildAuthorization` runs the function (with cross-program calls) and produces an
        // Authorization whose transitions carry program/function metadata and the actual
        // outputs — same structure a confirmed Transaction has, minus the proof.
        const authorization = await programManager.buildAuthorization({
          programName: simOptions.programName,
          functionName: simOptions.functionName,
          inputs: simOptions.inputs,
          programSource: simOptions.programSource,
          programImports: simOptions.programImports,
        })

        // Convert the wasm Transition objects into the wire-shaped tx that extractTransitions
        // consumes. Private outputs come back from an Authorization as TVK-encrypted ciphertexts
        // (Aleo's on-chain privacy model); decrypt with the caller's TVK first so plaintext
        // values are visible. `transition.toString()` emits the same wire-format JSON the chain
        // returns from `/transaction/confirmed/{id}` — Aleo-typed string values like '10u32',
        // 'aleo1...', or 'record1...' under each output's `value`.
        const tx = {
          execution: {
            transitions: authorization.transitions().map((t: any) => {
              let source = t
              if (accountViewKey) {
                try {
                  source = t.decryptTransition(t.tvk(accountViewKey))
                } catch {
                  // Foreign transition signed by another caller — leave outputs encrypted.
                }
              }
              return JSON.parse(source.toString())
            }),
          },
        }

        const { transitions, outputs } = extractTransitions(tx, decryptor)
        return { transitions, outputs }
      },

      execute: async (execOptions: ExecuteOptions): Promise<RawExecuteResult> => {
        const programManager = new currentSdk.ProgramManager(networkUrl, keyProvider, undefined)
        if (options.account) {
          programManager.setAccount(new currentSdk.Account({ privateKey: options.account.privateKey }))
        }
        const clientHeaders = Object.entries(execOptions.clientHeaders ?? {})
        if (isProvableHost(networkUrl)) {
          for (const [name, value] of clientHeaders) programManager.setHeader(name, value)
        }

        /** Convert microcredits (Veil API) to credits (SDK API) for priority fee */
        const priorityFee = Number(execOptions.fee) / 1_000_000

        /** Self-custody decryptor: use the local account's view key to decrypt owned record ciphertexts. */
        const accountViewKey = options.account ? ViewKey.from_string(options.account.viewKey) : undefined
        const decryptor: Decryptor | undefined = accountViewKey
          ? (ciphertext: string) => {
              const ct = RecordCiphertext.fromString(ciphertext)
              return ct.isOwner(accountViewKey) ? ct.decrypt(accountViewKey).toString() : null
            }
          : undefined

        /** Build a Veil publicClient bound to the current networkUrl for chain polling. */
        const buildPollingClient = () => {
          const client = createPublicClient({ transport: http(networkUrl, { network: configNetwork as Network }) })
          if (!execOptions.clientHeaders) return client
          const request: typeof client.request = (args) =>
            client.request({ ...args, clientHeaders: { ...execOptions.clientHeaders, ...args.clientHeaders } })
          return Object.assign(Object.create(client), { request }) as typeof client
        }

        if (options.mode === 'delegated') {
          const proverUrl = resolveProverUrl()
          if (!proverUrl) throw new ConfigurationError('Delegated execution requires proverUrl. Pass proverUrl to createProvingConfig or createAleoClient.')

          let response: any
          try {
            const provingRequest = await programManager.provingRequest({
              programName: execOptions.programName,
              programSource: execOptions.programSource,
              programImports: execOptions.programImports,
              functionName: execOptions.functionName,
              inputs: execOptions.inputs,
              priorityFee,
              privateFee: execOptions.privateFee ?? false,
              ...(execOptions.feeRecord ? { feeRecord: execOptions.feeRecord } : {}),
              // Submit from this client when a progress callback is present,
              // so it can save the proved transaction before broadcast.
              broadcast: !execOptions.onProgress,
              useFeeMaster: execOptions.feeRecord ? false : options.useFeeMaster ?? false,
            })

            const dpsClient = new AleoNetworkClient(proverUrl)
            if (isProvableHost(proverUrl)) {
              for (const [name, value] of clientHeaders) dpsClient.setHeader(name, value)
            }

            const auth = async (forceRefresh: boolean) => {
              if (options.auth) return { auth: options.auth }
              if (session) return { jwtData: await session.getJwt({ forceRefresh }) }
              return { apiKey: options.apiKey, consumerId: options.consumerId }
            }

            // The safe variant reports HTTP status instead of throwing, which is
            // what makes a rejected credential distinguishable from a proving
            // failure. Minting happens outside the submit so a mint failure
            // surfaces as itself rather than as a proving error.
            let credentials = await auth(false)
            let result = await dpsClient.submitProvingRequestSafe({
              provingRequest,
              url: proverUrl,
              ...credentials,
            })
            // A freshly minted JWT can reach a prover that has not yet synced
            // the credential, so one replacement attempt is worth making.
            if (!result.ok && (result.status === 401 || result.status === 403) && session) {
              credentials = await auth(true)
              result = await dpsClient.submitProvingRequestSafe({
                provingRequest,
                url: proverUrl,
                ...credentials,
              })
            }
            if (!result.ok) {
              throw new ProvingError({
                message: `Delegated proving failed (HTTP ${result.status}): ${result.error?.message ?? 'unknown error'}`,
                statusCode: result.status,
              })
            }
            response = result.data
          } catch (e) {
            if (e instanceof BaseError) throw e
            throw classifyProvingError(e)
          }

          const txId = response.transaction?.id
          if (!txId) throw new ConfigurationError('DPS response did not contain a transaction ID — check prover service configuration.')

          // A journalled execution must return the proved transaction before any
          // broadcast, including delegated proving. The awaited callback persists it.
          if (execOptions.onProgress) {
            await execOptions.onProgress({ type: 'transaction-prepared', transactionId: txId, transaction: response.transaction })
            const submitted = await buildPollingClient().request({ method: 'sendTransaction', params: { transaction: JSON.stringify(response.transaction) } })
            if (submitted !== txId) throw new ConfigurationError('Broadcast returned an unexpected transaction id')
          }
          const broadcastResult = execOptions.onProgress ? { status: 'Accepted' } : response.broadcast_result
          if (!broadcastResult || broadcastResult.status !== 'Accepted') {
            const message = broadcastResult?.status === 'Skipped'
              ? 'Delegated prover skipped transaction broadcast'
              : broadcastResult?.message ?? 'Delegated prover did not report an accepted transaction broadcast'
            const error = new Error(message) as Error & { status?: number }
            if (broadcastResult && 'status_code' in broadcastResult) {
              error.status = Number(broadcastResult.status_code)
            }
            throw classifyBroadcastError(error, txId)
          }

          await execOptions.onProgress?.({ type: 'transaction-submitted', transactionId: txId })
          const confirmedTx = await waitForConfirmation(buildPollingClient(), txId, options.confirmationTimeout)
          await execOptions.onProgress?.({ type: 'transaction-confirmed', transactionId: txId })
          const { transitions, outputs } = extractTransitions(confirmedTx, decryptor)
          return { transactionId: txId, transitions, outputs }

        } else {
          let tx: any
          try {
            tx = await programManager.buildExecutionTransaction({
              programName: execOptions.programName,
              functionName: execOptions.functionName,
              inputs: execOptions.inputs,
              priorityFee,
              privateFee: execOptions.privateFee ?? false,
              ...(execOptions.feeRecord ? { feeRecord: execOptions.feeRecord } : {}),
              program: execOptions.programSource,
              imports: execOptions.programImports,
            })
          } catch (e) {
            if (e instanceof BaseError) throw e
            throw new ProvingError({ message: e instanceof Error ? e.message : String(e), cause: e as Error })
          }

          // Serialize the proved transaction so the callback can save it for
          // recovery before it is submitted to the network.
          const prepared = JSON.parse(tx.toString()) as Transaction
          await execOptions.onProgress?.({ type: 'transaction-prepared', transactionId: prepared.id, transaction: prepared })
          let txId: string
          try {
            const submitClient = new AleoNetworkClient(networkUrl)
            submitClient.setVerboseErrors(false)
            if (isProvableHost(networkUrl)) {
              for (const [name, value] of clientHeaders) submitClient.setHeader(name, value)
            }
            txId = await submitClient.submitTransaction(tx)
          } catch (e) {
            if (e instanceof BaseError) throw e
            throw classifyBroadcastError(e)
          }

          await execOptions.onProgress?.({ type: 'transaction-submitted', transactionId: txId })
          const confirmedTx = await waitForConfirmation(buildPollingClient(), txId, options.confirmationTimeout)
          await execOptions.onProgress?.({ type: 'transaction-confirmed', transactionId: txId })
          const { transitions, outputs } = extractTransitions(confirmedTx, decryptor)
          return { transactionId: txId, transitions, outputs }
        }
      },

      decrypt: async (cipherText) => {
        if (!options.account?.viewKey) {
          throw new Error(
            'decrypt requires an account with a viewKey on the proving config.',
          )
        }
        return currentSdk.ViewKey.from_string(options.account.viewKey).decrypt(cipherText)
      },

      switchNetwork: async (newNetwork) => {
        if (newNetwork !== 'mainnet' && newNetwork !== 'testnet') {
          throw new Error(
            `loadNetwork supports 'mainnet' or 'testnet' (received '${newNetwork}').`,
          )
        }
        currentSdk = (await loadSdk(newNetwork as SupportedNetwork)) as SdkModule
        silenceSdkLogs(currentSdk)
        keyProvider = new currentSdk.AleoKeyProvider()
        keyProvider.useCache(true)
        // Confirmation polling and the prover endpoint both read this, so it
        // must move with the switch or a delegated client proves and polls the
        // chain it just left.
        configNetwork = newNetwork as SupportedNetwork
      },
    }
  }

  // The RSS returns record fields in snake_case (record_plaintext,
  // program_name, …); the veil OwnedRecord contract is camelCase. Map them —
  // a bare cast silently leaves recordPlaintext undefined, which reads as an
  // unspendable wallet. Fields whose two casings coincide are read directly;
  // the rest accept either case so a future camelCase SDK build keeps working.
  // `uid` and `recordView` are privacy-wallet-adapter concepts the RSS does
  // not supply, so they are intentionally omitted.
  function toOwnedRecord(raw: Record<string, unknown>): OwnedRecord {
    const pick = (snake: string, camel: string): unknown => raw[snake] ?? raw[camel]
    return {
      blockHeight: pick('block_height', 'blockHeight') as number | undefined,
      blockTimestamp: pick('block_timestamp', 'blockTimestamp') as number | undefined,
      commitment: raw.commitment as string | undefined,
      functionName: pick('function_name', 'functionName') as string | undefined,
      outputIndex: pick('output_index', 'outputIndex') as number | undefined,
      owner: raw.owner as string | undefined,
      programName: pick('program_name', 'programName') as string,
      recordCiphertext: pick('record_ciphertext', 'recordCiphertext') as string | undefined,
      recordName: pick('record_name', 'recordName') as string | undefined,
      sender: raw.sender as string | undefined,
      spent: raw.spent as boolean | undefined,
      tag: raw.tag as string,
      transactionId: pick('transaction_id', 'transactionId') as string | undefined,
      transitionId: pick('transition_id', 'transitionId') as string | undefined,
      transactionIndex: pick('transaction_index', 'transactionIndex') as number | undefined,
      transitionIndex: pick('transition_index', 'transitionIndex') as number | undefined,
      recordPlaintext: (pick('record_plaintext', 'recordPlaintext') as string | undefined) ?? '',
    }
  }

  // A scanner's UUID is issued at registration; owned() rejects locally
  // without one. Register once, lazily, and memoize the in-flight promise so
  // concurrent scans share a single round-trip. Account or network changes
  // replace the whole object (one registration per scanner build).
  function makeRegisterOnce(startBlock: number) {
    let registration: Promise<void> | undefined
    return {
      ensure(
        scanner: InstanceType<SdkModule['RecordScanner']>,
        viewKey: ReturnType<SdkModule['ViewKey']['from_string']>,
      ): Promise<void> {
        if (!registration) {
          registration = (async () => {
            const result = await scanner.registerEncrypted(viewKey, startBlock)
            if (!result.ok) {
              registration = undefined // allow a later retry after a transient failure
              throw new Error(
                `Record scanner registration failed (HTTP ${result.status}): ${result.error?.message ?? 'unknown error'}`,
              )
            }
          })()
        }
        return registration
      },
    }
  }

  // Scans owned records with bounded retry. owned() returns a discriminated
  // result on HTTP error but *throws* on a network failure or an invalidated
  // UUID — both paths are retried here. A freshly-minted JWT can momentarily
  // hit an RSS backend that has not yet synced the credential (HTTP 401), and
  // the SDK caches that JWT for the scanner's lifetime — so between attempts it
  // is dropped (setJwtData(undefined) forces a re-mint), backed off, and retried,
  // giving the backend time to catch up. A non-transient status surfaces at once.
  //
  // 429/5xx are always transient; a 401/403 is only worth retrying when a JWT
  // can actually be re-minted (apiKey configured) — on an unauthenticated
  // scanner those are permanent, so retrying just burns backoff.
  /**
   * Rejects provisioned-key auth combined with any consumer-lifecycle option.
   *
   * The two models are disjoint: a handed-out key registers nothing, persists
   * nothing, and mints nothing, so a consumer option beside it means the
   * caller misunderstands which gateway they target. Names the options
   * actually passed, and throws before any work is done.
   *
   * @param auth The keyed auth option, when given.
   * @param conflicts Consumer-lifecycle options by name; truthy values conflict.
   * @throws ConfigurationError when `auth` is combined with any truthy conflict.
   */
  function assertKeyedAuthAlone(
    auth: ProvableKeyedAuth | undefined,
    conflicts: Record<string, unknown>,
  ): void {
    if (!auth) return
    const named = Object.keys(conflicts).filter((key) => conflicts[key])
    if (named.length) {
      throw new ConfigurationError(
        `Provisioned-key auth is mutually exclusive with ${named.join(', ')} — edge API keys are handed out, not registered.`,
      )
    }
  }

  async function scanOwned(
    scanner: InstanceType<SdkModule['RecordScanner']>,
    params: RequestRecordsParameters,
    session?: ProvableSession,
  ): Promise<OwnedRecord[]> {
    // Built once: the body is identical across retries, and rebuilding it per
    // attempt would let a mutation by owned() (which stamps `uuid` onto the
    // object it is given) go unnoticed.
    const ownedFilter = buildOwnedFilter(params)
    const ALWAYS_RETRY = new Set([429, 500, 502, 503, 504])
    const AUTH_RETRY = new Set([401, 403])
    // A 401 is worth one more attempt only when the session can mint a
    // replacement token. Cached, so this costs nothing after the first scan. A
    // keyed, credential-less, or default-gateway scanner has nothing to swap,
    // so retrying would only burn backoff.
    const canReMint = !!session && !!(await session.getJwt())
    const retryable = (status: number) => ALWAYS_RETRY.has(status) || (canReMint && AUTH_RETRY.has(status))
    const MAX_ATTEMPTS = 4
    let last = ''
    let lastStatus: number | undefined
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        const result = await scanner.owned(ownedFilter)
        if (result.ok) return (result.data ?? []).map((r) => toOwnedRecord(r as Record<string, unknown>))
        last = `HTTP ${result.status}: ${result.error?.message ?? 'unknown error'}`
        lastStatus = result.status
        if (!retryable(result.status)) break
      } catch (err) {
        // owned() throws (rather than returning a result) on a network failure
        // or an invalidated UUID — treat as transient and retry.
        last = err instanceof Error ? err.message : String(err)
        lastStatus = undefined
      }
      if (attempt === MAX_ATTEMPTS - 1) break
      // Replace the token only when it was the thing rejected. A 429 or 5xx says
      // nothing about the credential, and re-minting on those costs a round-trip
      // and swaps the token the proving path shares.
      if (canReMint && lastStatus !== undefined && AUTH_RETRY.has(lastStatus)) {
        scanner.setJwtData(await session!.getJwt({ forceRefresh: true }))
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
    }
    throw new Error(`Record scan failed (${last})`)
  }

  function createRemoteScanner(options: {
    waitForSync?: boolean
    syncTimeoutMs?: number
    url?: string
    consumerId?: string
    apiKey?: string
    session?: ProvableSession
    startBlock?: number
    auth?: ProvableKeyedAuth
  } = {}): RecordProvider & {
    url: string
    setSession: (session: ProvableSession) => void
    setAuth: (auth: ProvableKeyedAuth) => void
  } {
    if (options.syncTimeoutMs !== undefined && (!Number.isSafeInteger(options.syncTimeoutMs) || options.syncTimeoutMs < 1)) {
      throw new ConfigurationError('syncTimeoutMs must be a positive integer in milliseconds')
    }
    assertKeyedAuthAlone(options.auth, {
      session: options.session,
      apiKey: options.apiKey,
      consumerId: options.consumerId,
    })
    // A lone apiKey is ambiguous: half of the retired consumer pair, or a
    // provisioned gateway key that belongs in `auth`. Fail here rather than
    // guess which one the caller meant.
    if (!options.session && options.apiKey && !options.consumerId) {
      throw new ConfigurationError(
        "Record scanning with an apiKey also needs consumerId. Pass both, use auth: { mode: 'api-key' } for a provisioned key, or omit both for the open gateway.",
      )
    }
    // The RecordScanner class is network-bound: a scanner built from a given
    // SDK module scans that module's network. Network switching rebuilds the
    // scanner (and the wasm view key) from the target network's module.
    let scannerSdk: Pick<SdkModule, 'RecordScanner' | 'ViewKey'> = { RecordScanner, ViewKey }
    let scanner: InstanceType<SdkModule['RecordScanner']> | undefined
    let viewKey: ReturnType<SdkModule['ViewKey']['from_string']> | undefined
    let viewKeyString: string | undefined
    let registration = makeRegisterOnce(options.startBlock ?? 0)
    // One slot for the credential source: a JWT session or a provisioned key,
    // never both. The discriminant is the keyed variant's `mode` field.
    let credential: ProvableSession | ProvableKeyedAuth | undefined =
      options.auth ?? sessionForCredentials(options, options.url)
    const sessionOf = (source: typeof credential): ProvableSession | undefined =>
      source && !('mode' in source) ? source : undefined
    sessionOf(credential)?.attach('recordScanning')
    const url = options.url ?? DEFAULT_SCANNER_URL

    function buildScanner() {
      if (!viewKeyString) return // no active account yet — nothing to rebuild
      viewKey = scannerSdk.ViewKey.from_string(viewKeyString)
      // Keyed auth rides in the scanner itself — there is no token to supply
      // per scan. Under a session the credentials stay out of the scanner so
      // only one party mints.
      const credentialProps =
        credential && 'mode' in credential
          ? { auth: credential }
          : credential
            ? {}
            : {
                ...(options.consumerId ? { consumerId: options.consumerId } : {}),
                ...(options.apiKey ? { apiKey: options.apiKey } : {}),
              }
      scanner = new scannerSdk.RecordScanner({
        url,
        ...credentialProps,
        viewKeys: [viewKey],
        decryptEnabled: true,
        autoReRegister: true,
      })
      // Each build gets its own registration: view keys register per account
      // AND per network, and the old promise stays bound to the scanner a
      // concurrent scan may still hold.
      registration = makeRegisterOnce(options.startBlock ?? 0)
    }

    return {
      url,
      setAccount: (account: { viewKey: string }) => {
        viewKeyString = account.viewKey
        buildScanner()
      },

      /**
       * Shares a Provable API session with this scanner.
       *
       * Called by {@link createAleoClient} so one session covers proving and
       * scanning. Takes effect on the next scan — the token is applied at the
       * scan boundary, not at construction.
       */
      setSession: (next: ProvableSession) => {
        credential = next
        next.attach('recordScanning')
        // Rebuild so the scanner drops any credentials it was constructed with;
        // leaving them in place would let the SDK mint alongside the session.
        buildScanner()
      },

      /**
       * Shares provisioned-key auth with this scanner.
       *
       * Called by {@link createAleoClient} when the client uses the edge
       * gateway's keyed model. Replaces any session, since the two models are
       * mutually exclusive. Takes effect on the next scan.
       */
      setAuth: (next: ProvableKeyedAuth) => {
        credential = next
        // A live scanner swaps its auth in place, keeping the registration and
        // the parsed view key; a rebuild would force both to be redone.
        if (scanner) scanner.setAuth(next)
        else buildScanner()
      },

      requestRecords: async (params: RequestRecordsParameters): Promise<OwnedRecord[]> => {
        if (!scanner) {
          throw new Error('No active account set on record scanner. Call setAccount() first.')
        }

        // Pin this scan to the current build: a concurrent setAccount or
        // switchNetwork swaps the closures, and mixing builds mid-scan would
        // register one scanner and scan another.
        const activeScanner = scanner
        const activeViewKey = viewKey!
        const activeRegistration = registration
        // Pin the credential with the build: a concurrent setAuth or
        // setSession must not swap models mid-scan.
        const activeSession = sessionOf(credential)

        // Apply the token before registration, not just before the scan:
        // registering a view key is itself an authenticated call. Keyed auth
        // rides in the scanner, so there is no token to apply.
        if (activeSession) activeScanner.setJwtData(await activeSession.getJwt())
        await activeRegistration.ensure(activeScanner, activeViewKey)
        if (options.waitForSync) {
          // An incomplete scan could trigger needless joins or splits. Wait for
          // the existing scanner registration to catch up before reading a page.
          const deadline = Date.now() + (options.syncTimeoutMs ?? 300_000)
          let reregistered = false
          while (true) {
            const status = await activeScanner.status()
            // status() does not use owned()'s registration recovery. Retry one
            // expired registration explicitly, then surface any further failure.
            if (!status.ok && status.status === 422 && !reregistered) {
              const registration = await activeScanner.registerEncrypted(activeViewKey, options.startBlock ?? 0)
              if (!registration.ok) throw new Error(`Record scanner registration failed (HTTP ${registration.status})`)
              reregistered = true
              continue
            }
            if (!status.ok) throw new Error(`Record scanner status failed (HTTP ${status.status})`)
            if (status.data.synced) break
            if (Date.now() >= deadline) throw new Error('Record scanner synchronization timed out')
            await new Promise((resolve) => setTimeout(resolve, 1000))
          }
        }
        return scanOwned(activeScanner, params, activeSession)
      },

      switchNetwork: async (newNetwork: string) => {
        if (newNetwork !== 'mainnet' && newNetwork !== 'testnet') {
          throw new Error(
            `Record scanning supports 'mainnet' or 'testnet' (received '${newNetwork}').`,
          )
        }
        scannerSdk = (await loadSdk(newNetwork as SupportedNetwork)) as SdkModule
        buildScanner()
      },
    }
  }

  function createStandaloneScanner(options: {
    url?: string
    consumerId?: string
    viewKey: string
    apiKey?: string
    session?: ProvableSession
    startBlock?: number
    auth?: ProvableKeyedAuth
  }): StandaloneRecordScanner {
    assertKeyedAuthAlone(options.auth, {
      session: options.session,
      apiKey: options.apiKey,
      consumerId: options.consumerId,
    })
    // A lone apiKey is ambiguous: half of the retired consumer pair, or a
    // provisioned gateway key that belongs in `auth`. Fail here rather than
    // guess which one the caller meant.
    if (!options.session && options.apiKey && !options.consumerId) {
      throw new ConfigurationError(
        "Record scanning with an apiKey also needs consumerId. Pass both, use auth: { mode: 'api-key' } for a provisioned key, or omit both for the open gateway.",
      )
    }
    const viewKey = ViewKey.from_string(options.viewKey)
    // Deliberately not attached: a standalone scanner is not pluggable into a
    // wallet client, so no client's `applied` report covers it.
    const session = sessionForCredentials(options, options.url)
    // Keyed auth rides in the scanner itself. Credentials only when no
    // session mints on this scanner's behalf.
    const credentialProps = options.auth
      ? { auth: options.auth }
      : session
        ? {}
        : {
            ...(options.consumerId ? { consumerId: options.consumerId } : {}),
            ...(options.apiKey ? { apiKey: options.apiKey } : {}),
          }
    const scanner = new RecordScanner({
      url: options.url ?? DEFAULT_SCANNER_URL,
      ...credentialProps,
      viewKeys: [viewKey],
      decryptEnabled: true,
      autoReRegister: true,
    })
    const registration = makeRegisterOnce(options.startBlock ?? 0)

    return {
      requestRecords: async (params: RequestRecordsParameters): Promise<OwnedRecord[]> => {
        // Registration is authenticated too, so the token goes in first.
        if (session) scanner.setJwtData(await session.getJwt())
        await registration.ensure(scanner, viewKey)
        return scanOwned(scanner, params, session)
      },
    }
  }

  function createAleoClient(options: {
    paymentRecipients?: PaymentRecipientResolver
    recordManagement?: RecordManagementConfig
    privateKey: string
    networkUrl?: string
    provingMode?: 'delegated' | 'local'
    proverUrl?: string
    apiKey?: string
    consumerId?: string
    /** Forwarded to `createProvingConfig` — requests delegated FeeMaster payment. Defaults to true. */
    useFeeMaster?: boolean
    confirmationTimeout?: number
    username?: string | (() => string)
    credentialStore?: ProvableCredentialStore
    session?: ProvableSession
    auth?: ProvableKeyedAuth
    records?: RecordProvider & {
      url?: string
      setSession?: (session: ProvableSession) => void
      setAuth?: (auth: ProvableKeyedAuth) => void
    }
  }): {
    publicClient: PublicClient
    walletClient: ProvableWalletClient
    account: LocalAccount<'privateKey'>
  } {
    assertKeyedAuthAlone(options.auth, {
      apiKey: options.apiKey,
      consumerId: options.consumerId,
      username: options.username,
      credentialStore: options.credentialStore,
      session: options.session,
    })
    // Every hosted service defaults to the gateway, so a bare private key is a
    // working client. The scanner is built here rather than by the caller;
    // its url stays the default unless the caller passes their own provider.
    const networkUrl = options.networkUrl ?? DEFAULT_NETWORK_URL
    const records = options.records ?? createRemoteScanner()

    // A keyed client must be able to hand its key to the record provider; a
    // provider without setAuth would scan unauthenticated and 401 at runtime.
    if (options.auth && !records.setAuth) {
      throw new ConfigurationError(
        'Provisioned-key auth needs a record provider with setAuth — pass a scanner from createRemoteScanner, or construct the provider with the key.',
      )
    }

    const account = privateKeyToAccount(options.privateKey)
    const transport = http(networkUrl, { network: network as Network })

    // One session for the whole client, so a single authenticateProvableApi()
    // covers proving and scanning. Keyed auth builds none. The session mints
    // only when the client is aimed at a legacy gateway and holds a pair; on
    // the default gateway it carries the credentials and mints nothing.
    const credentials =
      options.consumerId && options.apiKey
        ? { consumerId: options.consumerId, apiKey: options.apiKey }
        : undefined
    // Whether the caller named a credential source. Without one the session is
    // not shared with the record provider, so a scanner aimed at the open
    // gateway stays exactly as it was built.
    const configured = !!(credentials || options.credentialStore || options.session)
    const session = options.auth
      ? undefined
      : options.session ??
        createProvableSession({
          credentials,
          store: options.credentialStore ?? memoryCredentialStore(),
          // The prover names the legacy gateway first; a legacy scanner url
          // counts too, so a client on the default prover that scans the
          // legacy service still mints for it.
          baseUrl: legacyMintRoot(options.proverUrl, records.url),
        })

    const proving = createProvingConfig({
      mode: options.provingMode ?? 'delegated',
      networkUrl,
      proverUrl: options.proverUrl,
      session,
      auth: options.auth,
      // Ignored by the proving config whenever a session is present, which is
      // where the one-minter rule is enforced.
      apiKey: options.apiKey,
      consumerId: options.consumerId,
      account,
      // The hosted prover pays fees by default, so an account holding no public
      // credits can write; a caller funding its own fees opts out.
      useFeeMaster: options.useFeeMaster ?? true,
      ...(options.confirmationTimeout !== undefined
        ? { confirmationTimeout: options.confirmationTimeout }
        : {}),
    })

    const publicClient = createPublicClient({ transport })

    // Credentials before account: sharing them rebuilds the scanner to drop
    // any credentials it was constructed with, and setAccount is what triggers
    // the one build that matters. Only shared when the caller named a
    // credential source — an unconfigured client must leave a scanner aimed at
    // an open service exactly as it was.
    if (options.auth) records.setAuth?.(options.auth)
    else if (configured && session) records.setSession?.(session)
    records.setAccount({ viewKey: account.viewKey })

    const walletClient = createWalletClient({
      account,
      transport,
      proving,
      recordProvider: records,
      // Pass record settings when creating the client so every wallet action uses them.
      recordManagement: options.recordManagement,
      paymentRecipients: options.paymentRecipients ?? createPaymentRecipientResolver(),
    }).extend(provableApiActions())

    return { publicClient, walletClient, account }
  }

  return {
    network,
    privateKeyToAccount,
    mnemonicToAccount,
    generateMnemonicAccount,
    generateAccount,
    decryptRecord,
    verifySignature,
    createNetworkClient,
    generateFreezelistProof: (params) => generateFreezelistProof(currentSdk, params),
    createProvingConfig,
    createRemoteScanner,
    createStandaloneScanner,
    createAleoClient,
  }
}

// ---------------------------------------------------------------------------
// Standalone exports — synchronous helpers and devnode client factory.
// These use the statically-imported SDK (testnet binaries) so they work
// without an awaited loadNetwork() call.
// ---------------------------------------------------------------------------

// Consensus version activation heights the WASM layer assumes when building
// devnode transactions. MUST mirror the CONSENSUS_VERSION_HEIGHTS default that
// @provablehq/veil-aleo-devnode passes to the aleo-devnode process, so the
// transaction builder and the node agree on which consensus version is active
// at each height. The values equal snarkVM 4.12's built-in
// TEST_CONSENSUS_VERSION_HEIGHTS (@provablehq/sdk 0.13.0, aleo-devnode 0.4.0):
// 22 entries, V1 at genesis and V2–V22 one block apart from height 5.
// aleo-devnode auto-advances to height 25 at startup, so a ready node runs the
// latest consensus version (V22) before the first caller transaction. snarkVM
// 4.12 validates the list — exactly one entry per consensus version, first
// height 0, scheduled heights strictly increasing, only a u32::MAX tail may
// repeat — and a bad list panics inside the WASM with an opaque `unreachable`.
const DEVNODE_CONSENSUS_HEIGHTS = '0,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25'

/** Creates a new random Aleo account (uses static SDK binaries). */
export function generateAccount(): LocalAccount<'privateKey'> {
  const sdkAccount = new Account()
  return privateKeyToAccount(sdkAccount.privateKey().to_string())
}

/**
 * Creates a fully-wired client pair pointing at a local Aleo Devnode instance.
 *
 * Devnode is a lightweight local Aleo node (similar to Foundry's Anvil) that
 * bypasses consensus and skips ZK proof generation, enabling rapid program iteration.
 * The seeded account is pre-funded; both key and socket address can be overridden.
 *
 * The returned wallet client supports `executeContract`. Its confirmation wait
 * resolves once the devnode includes the transaction in a block — automatic
 * after broadcast by default; under `manualBlockCreation` the caller must
 * advance blocks (e.g. a test client's `advanceBlock`) while the call is
 * pending. Record outputs owned by the client's account are decrypted to
 * plaintext in the result; foreign records are dropped.
 *
 * @param options.recordManagement Optional shared record reservations and recovery.
 *   Defaults to disabled; local chains should supply a distinct chainId when enabled.
 * @example
 * ```ts
 * // Zero-config — uses seeded key and localhost:3030
 * const { publicClient, walletClient, account } = createDevnodeClient()
 *
 * // Custom key or socket address
 * const { publicClient, walletClient, account } = createDevnodeClient({
 *   privateKey: 'APrivateKey1...',
 *   socketAddr: '127.0.0.1:4040',
 * })
 * ```
 */
export function createDevnodeClient(options?: {
  recordManagement?: RecordManagementConfig
  privateKey?: string
  /** Socket address of the devnode, e.g. "127.0.0.1:3030" */
  socketAddr?: string
}): { publicClient: PublicClient; walletClient: WalletClient; account: LocalAccount<'privateKey'> } {
  const url = `http://${options?.socketAddr ?? DEVNODE_ADDR}`
  const account = privateKeyToAccount(options?.privateKey ?? DEVNODE_PRIVATE_KEY)
  const sdkAccount = new Account({ privateKey: account.privateKey })
  const transport = http(url, { network: 'testnet' })

  const keyProvider = new AleoKeyProvider()
  keyProvider.useCache(true)

  // Initialize the wasm consensus heights before any wasm build or parse call
  // this client makes. Idempotent get-or-init: safe to call per client.
  getOrInitConsensusVersionTestHeights(DEVNODE_CONSENSUS_HEIGHTS)

  // Created before the proving config so `execute` can broadcast and poll
  // through the same transport-backed client the caller receives.
  const publicClient = createPublicClient({ transport })

  /**
   * Builds an unproven devnode execution transaction. `imports` must already
   * map program id → source; resolution of dynamic-dispatch import names
   * happens in `buildTransaction`, not here. Priority fees are always 0 on
   * the devnode path — a caller-supplied fee is ignored.
   */
  const buildExecutionTx = async (opts: {
    programName: string
    functionName: string
    inputs: string[]
    privateFee?: boolean | undefined
    feeRecord?: string | undefined
    imports?: Record<string, string> | undefined
  }) => {
    const programManager = new ProgramManager(url, keyProvider, undefined)
    programManager.setAccount(sdkAccount)
    return programManager.buildDevnodeExecutionTransaction({
      programName: opts.programName,
      functionName: opts.functionName,
      priorityFee: 0,
      privateFee: opts.privateFee ?? false,
      ...(opts.feeRecord ? { feeRecord: opts.feeRecord } : {}),
      inputs: opts.inputs,
      ...(opts.imports ? { imports: opts.imports } : {}),
    })
  }

  const proving: ProvingConfig = {
    mode: 'devnode',
    estimateExecutionFee: (params) => estimateBaseFee(new ProgramManager(url, keyProvider, undefined), params),
    generateFreezelistProof: async (params) => generateFreezelistProof(await loadSdk('testnet'), params),
    buildDeployment: async (deployOptions: BuildDeploymentOptions) => {
      const programManager = new ProgramManager(url, keyProvider, undefined)
      programManager.setAccount(sdkAccount)
      const tx = await programManager.buildDevnodeDeploymentTransaction({
        program: deployOptions.program,
        priorityFee: 0,
        privateFee: deployOptions.privateFee ?? false,
      })
      return JSON.parse(tx.toString())
    },
    buildTransaction: async (txOptions: BuildTransactionOptions) => {
      // Fetch program sources for any call.dynamic targets the caller declared,
      // and recursively include their static imports as well.
      // Use direct REST calls instead of the SDK network client to avoid the
      // /latest_edition endpoint which returns 500 on the devnode.
      let imports: Record<string, string> | undefined
      if (txOptions.imports && txOptions.imports.length > 0) {
        const networkClient = new ProgramManager(url, keyProvider, undefined).networkClient
        imports = {}
        const queue = [...txOptions.imports]
        const seen = new Set<string>()
        while (queue.length > 0) {
          const name = queue.shift()!
          if (seen.has(name)) continue
          seen.add(name)
          const source = await networkClient.getProgram(name); // automatically throws.
          imports[name] = source;
          const importNames = Program.fromString(source).getImports(); // Invoke `wasm` to avoid regex.
          for (const dep of importNames) {
            if (dep && !seen.has(dep)) queue.push(dep)
          }
        }
      }

      const tx = await buildExecutionTx({
        programName: txOptions.programName,
        functionName: txOptions.functionName,
        inputs: txOptions.inputs,
        privateFee: txOptions.privateFee,
        ...(txOptions.feeRecord ? { feeRecord: txOptions.feeRecord } : {}),
        imports,
      })
      return JSON.parse(tx.toString())
    },
    execute: async (execOptions: ExecuteOptions): Promise<RawExecuteResult> => {
      const tx = await buildExecutionTx({
        programName: execOptions.programName,
        functionName: execOptions.functionName,
        inputs: execOptions.inputs,
        privateFee: execOptions.privateFee,
        ...(execOptions.feeRecord ? { feeRecord: execOptions.feeRecord } : {}),
        imports: execOptions.programImports,
      })

      // Save the proved transaction through the progress callback before
      // broadcasting to the devnode, as with local and delegated proving.
      const prepared = JSON.parse(tx.toString()) as Transaction
      await execOptions.onProgress?.({ type: 'transaction-prepared', transactionId: prepared.id, transaction: prepared })

      // Broadcast through the same transport-backed request writeContract uses.
      const txId = (await publicClient.request({
        method: 'sendTransaction',
        params: { transaction: tx.toString() },
      })) as string

      await execOptions.onProgress?.({ type: 'transaction-submitted', transactionId: txId })

      // The devnode auto-produces a block after broadcast by default; under
      // manualBlockCreation the caller must advance blocks for this to resolve.
      const confirmedTx = await waitForConfirmation(publicClient, txId)

      await execOptions.onProgress?.({ type: 'transaction-confirmed', transactionId: txId })

      // Self-custody decryptor: records owned by the devnode account surface
      // as plaintext; records owned by someone else (e.g. a compliance record
      // minted to an authority) pass through as ciphertext rather than being
      // dropped, so the outputs keep their transition positions — positional
      // consumers like the generated contract bindings depend on that.
      const accountViewKey = StaticViewKey.from_string(account.viewKey)
      const decryptor: Decryptor = (ciphertext: string) => {
        const ct = StaticRecordCiphertext.fromString(ciphertext)
        return ct.isOwner(accountViewKey) ? ct.decrypt(accountViewKey).toString() : ciphertext
      }
      const { transitions, outputs } = extractTransitions(confirmedTx, decryptor)
      return { transactionId: txId, transitions, outputs }
    },
  }

  const walletClient = createWalletClient({ account, transport, proving, recordManagement: options?.recordManagement, paymentRecipients: createPaymentRecipientResolver() })

  return { publicClient, walletClient, account }
}
