import type { TransactionInput } from '../types/inputRequest.js'
import { ConfigurationError } from '../errors/errors.js'

/**
 * Rejects exchange instructions in raw program inputs before any external work.
 * Generic calls do not establish which input is a recipient or how it receives funds.
 * @param inputs Encoded literals and wallet input requests selected for execution.
 * @throws ConfigurationError When a literal contains an unresolved exchange address.
 * @example assertNoExchangeInputs(['aleo1…', '1u64'])
 */
export function assertNoExchangeInputs(inputs: readonly TransactionInput[]): void {
  if (inputs.some(input => typeof input === 'string' && /aleox1/i.test(input))) {
    throw new ConfigurationError('ARC-0031 recipients require transfer with a configured paymentRecipients resolver; raw calls cannot establish delivery')
  }
}
