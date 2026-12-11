import type { PaymentRecipientResolver } from '../types/paymentRecipient.js'
import type { RpcAccount, LocalAccount } from '../types/account.js'
import type { ProvingConfig } from '../types/proving.js'
import type { RecordProvider } from '../types/records.js'
import type { RecordManagementConfig } from '../inventory/types.js'
import type { Transport } from '../types/transport.js'
import { createClient, type Client } from './createClient.js'
import { walletActions, type WalletActions } from './decorators/wallet.js'

/**
 * Configures an RPC wallet that handles proving and records.
 * @property account Connected wallet account.
 * @property transport Transport used for wallet requests and chain reads.
 * @property paymentRecipients Optional recipient validator and delivery policy. Defaults to unconfigured.
 * @property recordManagement Optional shared record reservations and recovery. Defaults to disabled.
 * @property key Optional client identifier. Defaults to wallet.
 * @property name Optional display name. Defaults to Wallet Client.
 */
export type RpcWalletClientConfig = {
  account: RpcAccount
  paymentRecipients?: PaymentRecipientResolver
  recordManagement?: RecordManagementConfig
  transport: Transport
  key?: string | undefined
  name?: string | undefined
  // No recordProvider — RPC wallets handle records via the wallet adapter
}

/**
 * Configures a local signing account with an explicit prover.
 * @property account Account holding the local signing key.
 * @property transport Transport used for chain reads and submission.
 * @property proving Prover configuration; use mode: devnode for a local node.
 * @property recordProvider Optional record source, required for requestRecords.
 * @property paymentRecipients Optional recipient validator and delivery policy. Defaults to unconfigured.
 * @property recordManagement Optional shared record reservations and recovery. Defaults to disabled.
 * @property key Optional client identifier. Defaults to wallet.
 * @property name Optional display name. Defaults to Wallet Client.
 */
export type LocalWalletClientConfig = {
  account: LocalAccount
  paymentRecipients?: PaymentRecipientResolver
  recordManagement?: RecordManagementConfig
  transport: Transport
  proving: ProvingConfig
  recordProvider?: RecordProvider
  key?: string | undefined
  name?: string | undefined
}

/**
 * Configuration for {@link createWalletClient}, one shape per account type.
 *
 * Use {@link RpcWalletClientConfig} with an RPC account, where the connected
 * wallet handles proving and records; use {@link LocalWalletClientConfig} with a
 * local account, where the caller supplies the proving configuration and,
 * optionally, a record provider.
 */
export type WalletClientConfig = RpcWalletClientConfig | LocalWalletClientConfig

/**
 * A base {@link Client} extended with the wallet actions (`writeContract`,
 * `transfer`, `signMessage`, and the rest) and a record provider.
 *
 * @property recordProvider Source of unspent records for a local account, or
 *   `undefined` for an RPC account (whose wallet supplies records).
 */
export type WalletClient = Client<WalletActions & {
  recordProvider: RecordProvider | undefined
}>

/**
 * Creates a client that signs and submits transactions.
 *
 * Use for writes to the chain — calling programs, transferring credits, deploying,
 * and signing messages. Pass an RPC account to delegate proving and records to a
 * connected wallet, or a local account with a proving configuration to prove in
 * process. The returned client's write methods sign and hit the network.
 *
 * @param config An RPC or local wallet configuration; see {@link WalletClientConfig}.
 * @returns A client carrying every wallet action.
 *
 * @example
 * import { createWalletClient, http, rpcAccount } from '@provablehq/veil-core'
 *
 * const client = createWalletClient({
 *   account: rpcAccount({
 *     address: 'aleo1...',
 *     sign: async (bytes) => bytes,
 *     signMessage: async (bytes) => bytes,
 *   }),
 *   transport: http('https://edge.provable.com/api/v2', { network: 'mainnet' }),
 * })
 */
export function createWalletClient(config: WalletClientConfig): WalletClient {
  const { key = 'wallet', name = 'Wallet Client', ...rest } = config
  const client = createClient({
    ...rest,
    proving: 'proving' in rest ? rest.proving : undefined,
    key,
    name,
  })

  // Attach the provider to the base client BEFORE extending: the wallet
  // actions close over this object, so a property set on the extended client
  // afterwards would be invisible to requestRecords' lookup (prototype chains
  // point derived → base, not the reverse).
  ;(client as { recordProvider?: RecordProvider }).recordProvider =
    'recordProvider' in rest ? rest.recordProvider : undefined

  return client.extend(walletActions) as WalletClient
}
