import type { PaymentRecipientContext, PaymentRecipientResolver } from '@provablehq/veil-core'
import { parsePaymentRecipient, resolvePaymentRecipient, type PaymentDelivery } from './paymentRecipient.js'

/**
 * Configures verification of recipient delivery for additional reviewed deployments.
 * @property getDelivery Optional classifier for deployments other than credits.aleo. Defaults to unknown; return public only after verifying the selected network, program, and function. Function names and token standards alone do not establish delivery.
 * @example const options: PaymentRecipientResolverOptions = { getDelivery: () => 'unknown' }
 */
export type PaymentRecipientResolverOptions = {
  getDelivery?: (context: PaymentRecipientContext) => PaymentDelivery
}

/**
 * Builds a recipient resolver backed by the Provable SDK without network requests.
 * Supports the native credits transfer functions on mainnet and testnet. Other
 * deployments require an explicit reviewed classifier; unknown delivery fails for
 * public-only recipients. Private funding remains compatible with public delivery.
 * @param options Optional classifier for additional deployments. Defaults to native credits only.
 * @returns A resolver for createWalletClient or useVeilWallet paymentRecipients configuration.
 * @throws PaymentRecipientError During resolution when input is invalid or required public delivery cannot be established.
 * @example
 * const paymentRecipients = createPaymentRecipientResolver()
 * const client = createWalletClient({ account, transport, paymentRecipients })
 */
export function createPaymentRecipientResolver(options: PaymentRecipientResolverOptions = {}): PaymentRecipientResolver {
  const getDelivery = options.getDelivery
  return {
    resolve({ recipient, ...context }) {
      // Snapshot and revalidate restored recipient state before consulting caller policy.
      const parsed = parsePaymentRecipient(recipient)
      let delivery: PaymentDelivery = 'unknown'
      if (context.program === 'credits.aleo' && (context.network === 'mainnet' || context.network === 'testnet')) {
        if (['transfer_public', 'transfer_public_as_signer', 'transfer_private_to_public'].includes(context.function)) delivery = 'public'
        else if (['transfer_private', 'transfer_public_to_private'].includes(context.function)) delivery = 'private'
      } else if (getDelivery) delivery = getDelivery(context)
      return resolvePaymentRecipient(parsed, delivery)
    },
  }
}
