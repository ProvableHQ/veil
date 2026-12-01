/**
 * Carries a transfer's delivery check across record preparation without serializing it into chain inputs.
 * @example const request = { [paymentRecipientGuard]: assertRecipient, program, function: functionName, inputs }
 */
export const paymentRecipientGuard = Symbol('paymentRecipientGuard')
