import { expectTypeOf, it } from 'vitest'
import type { PaymentRecipient as SdkRecipient, PaymentRecipientInput as SdkInput } from '@provablehq/sdk/mainnet.js'
import type { PaymentRecipient, PaymentRecipientInput, WalletClient, PaymentRecipientResolver } from '../../src/index.js'
it('keeps SDK recipient values compatible with core transfer inputs', () => {
  expectTypeOf<PaymentRecipient>().toEqualTypeOf<SdkRecipient>()
  expectTypeOf<PaymentRecipientInput>().toEqualTypeOf<SdkInput>()
  expectTypeOf<Parameters<WalletClient['transfer']>[0]['to']>().toEqualTypeOf<SdkInput>()
  expectTypeOf<PaymentRecipientResolver['resolve']>().returns.toEqualTypeOf<string>()
})
