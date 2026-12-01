import { describe, expect, it } from 'vitest'
import * as sdk from '@provablehq/sdk/mainnet.js'
import { parsePaymentRecipient, encodeExchangeAddress, resolvePaymentRecipient, PaymentRecipientError } from '../src/paymentRecipient.js'

const canonical = 'aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'
const marked = 'aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'

describe('ARC-0031 SDK binding', () => {
  it('exposes the SDK implementation and error class without wrapping them', () => {
    expect(parsePaymentRecipient).toBe(sdk.parsePaymentRecipient)
    expect(encodeExchangeAddress).toBe(sdk.encodeExchangeAddress)
    expect(resolvePaymentRecipient).toBe(sdk.resolvePaymentRecipient)
    expect(PaymentRecipientError).toBe(sdk.PaymentRecipientError)
  })

  it('preserves the exchange instruction across JSON storage and revalidation', () => {
    const recipient = parsePaymentRecipient(marked)
    expect(Object.isFrozen(recipient)).toBe(true)
    expect(encodeExchangeAddress(canonical)).toBe(marked)
    const restored = JSON.parse(JSON.stringify(recipient))
    restored.recipientRequirement = 'unspecified'
    expect(resolvePaymentRecipient(restored, 'public')).toBe(canonical)
    expect(() => resolvePaymentRecipient(restored, 'private')).toThrow(
      expect.objectContaining({ code: 'public_delivery_required' }),
    )
    expect(() => resolvePaymentRecipient(restored, 'unknown')).toThrow(
      expect.objectContaining({ code: 'unknown_delivery' }),
    )
    restored.canonicalAddress = 'aleo1invalid'
    expect(() => parsePaymentRecipient(restored)).toThrow(
      expect.objectContaining({ code: 'invalid_recipient' }),
    )
  })

  it.each([canonical.toUpperCase(), marked.toUpperCase(), marked + '\n', marked.slice(0, -1) + 'q'])(
    'rejects invalid original spelling %s', (input) => {
      expect(() => parsePaymentRecipient(input)).toThrow(
        expect.objectContaining({ code: 'invalid_address' }),
      )
    },
  )
})
