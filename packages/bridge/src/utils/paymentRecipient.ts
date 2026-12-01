import { BridgeError } from '../errors/bridgeErrors.js'

/**
 * Rejects exchange instructions on routes without verified ARC-0031 delivery support.
 * Runs before pricing, compliance reads, wallet approvals, or encoding to bytes32.
 * @param recipient Original recipient, or undefined when an action uses the wallet account.
 * @throws BridgeError When the recipient carries an exchange marker.
 * @example assertBridgeRecipient('aleo1…')
 */
export function assertBridgeRecipient(recipient: string | undefined): void {
  if (recipient !== undefined && /^aleox/i.test(recipient.trim())) {
    throw new BridgeError('ARC-0031 public delivery is not established for this bridge route; retain the exchange instruction and use a supported transfer')
  }
}
