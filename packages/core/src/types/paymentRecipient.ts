import type { Network } from './wallet.js'

/**
 * Preserves a payment's identity and delivery instruction through review and storage.
 * Uses strings only; the configured resolver MUST revalidate restored objects.
 * @property canonicalAddress Validated account address used for chain inputs.
 * @property suppliedAddress Original address, including any ARC-0031 exchange marker.
 * @property recipientRequirement Public delivery for exchange recipients; otherwise unspecified.
 * @example const recipient: PaymentRecipient = { canonicalAddress: address, suppliedAddress: address, recipientRequirement: 'public' }
 */
export type PaymentRecipient = {
  readonly canonicalAddress: string
  readonly suppliedAddress: string
  readonly recipientRequirement: 'unspecified' | 'public'
}

/**
 * Accepts an original payment address or a preserved instruction for revalidation.
 * @example const recipient: PaymentRecipientInput = 'aleox1…'
 */
export type PaymentRecipientInput = string | PaymentRecipient

/**
 * Identifies the deployment and function whose recipient delivery must be established.
 * @property program Program actually selected for the transaction.
 * @property function Function actually selected for the transaction.
 * @property network Transport network, or undefined when no network is configured.
 * @example const context: PaymentRecipientContext = { program: 'credits.aleo', function: 'transfer_public', network: 'testnet' }
 */
export type PaymentRecipientContext = {
  program: string
  function: string
  network?: Network | undefined
}

/**
 * Configures payment validation without requiring a particular SDK or wallet in core.
 * Runs synchronously before records, proving, network access, or wallet prompts.
 * @property resolve Revalidates the recipient and verifies actual delivery, then returns its canonical address; throws when either cannot be established.
 * @example const client = createWalletClient({ account, transport, paymentRecipients: resolver })
 */
export type PaymentRecipientResolver = {
  resolve(params: PaymentRecipientContext & { recipient: PaymentRecipientInput }): string
}
