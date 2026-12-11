/**
 * Validates an Aleo payment address or restored recipient without network access.
 * Preserves the ARC-0031 public-delivery instruction alongside the canonical address.
 * @param input Original lowercase address or serialized recipient to revalidate.
 * @returns A frozen recipient containing canonical identity and delivery requirements.
 * @throws PaymentRecipientError When address validation or stored identity checks fail.
 * @example
 * const recipient = parsePaymentRecipient('aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u')
 */
export { parsePaymentRecipient } from '@provablehq/sdk/mainnet.js'

/**
 * Encodes a validated exchange address without changing its checksum.
 * Performs no network requests, signing, or proving.
 * @param input Canonical or already marked lowercase Aleo address.
 * @returns The address with the ARC-0031 exchange marker.
 * @throws PaymentRecipientError When the address is invalid.
 * @example
 * const exchange = encodeExchangeAddress('aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u')
 */
export { encodeExchangeAddress } from '@provablehq/sdk/mainnet.js'

/**
 * Resolves a recipient after checking an established delivery mode.
 * The caller MUST establish delivery from the actual program or route; source
 * balance and fee visibility do not establish recipient delivery. No network is contacted.
 * @param input Original address or restored recipient to validate.
 * @param delivery Established recipient delivery, or unknown when it cannot be verified.
 * @returns The canonical address suitable for chain inputs.
 * @throws PaymentRecipientError When input is invalid or delivery violates its requirement.
 * @example
 * const address = resolvePaymentRecipient(recipient, 'public')
 */
export { resolvePaymentRecipient } from '@provablehq/sdk/mainnet.js'

/**
 * Reports SDK recipient validation and delivery errors with a machine-readable code.
 * @property code Identifies invalid input, inconsistent identity, or incompatible delivery.
 * @example const error = new PaymentRecipientError('unknown_delivery', 'Public delivery is unverified')
 */
export { PaymentRecipientError } from '@provablehq/sdk/mainnet.js'

/**
 * Preserves canonical identity, supplied spelling, and the required delivery mode.
 * @property canonicalAddress Validated address used for chain inputs.
 * @property suppliedAddress Original validated spelling, including an exchange marker.
 * @property recipientRequirement Public for exchange recipients; otherwise unspecified.
 * @example const recipient: PaymentRecipient = parsePaymentRecipient(address)
 */
export type { PaymentRecipient } from '@provablehq/sdk/mainnet.js'
/**
 * Accepts an original address or a previously parsed recipient for revalidation.
 * @example const input: PaymentRecipientInput = parsePaymentRecipient(address)
 */
export type { PaymentRecipientInput } from '@provablehq/sdk/mainnet.js'
/**
 * Distinguishes public-only recipients from recipients without a delivery requirement.
 * @example const requirement: RecipientRequirement = 'public'
 */
export type { RecipientRequirement } from '@provablehq/sdk/mainnet.js'
/**
 * Identifies verified public or private delivery, or an unverified route.
 * @example const delivery: PaymentDelivery = 'unknown'
 */
export type { PaymentDelivery } from '@provablehq/sdk/mainnet.js'
/**
 * Identifies invalid addresses, inconsistent recipients, and incompatible or unknown delivery.
 * @example const code: PaymentRecipientErrorCode = 'public_delivery_required'
 */
export type { PaymentRecipientErrorCode } from '@provablehq/sdk/mainnet.js'
