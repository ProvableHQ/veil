import { describe, expect, it, vi } from 'vitest'
import { createPaymentRecipientResolver } from '../../provable-sdk/src/paymentRecipientResolver.js'

const wallet = vi.hoisted(() => ({ connected: true, address: 'aleo1wallet', network: 'testnet', executeTransaction: vi.fn().mockResolvedValue({ transactionId: 'at1payment' }) }))
vi.mock('react', () => ({ useMemo: (factory: () => unknown) => factory() }))
vi.mock('@provablehq/aleo-wallet-adapter-react', () => ({ useWallet: () => wallet }))
import { useVeilWallet } from '../src/useVeilWallet.js'

const marked = 'aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'
describe('React payment recipient configuration', () => {
  it('passes the optional resolver through to the connected wallet client', async () => {
    wallet.executeTransaction.mockClear()
    const { walletClient } = useVeilWallet({ paymentRecipients: createPaymentRecipientResolver() })
    await walletClient!.transfer({ to: marked, amount: 1n })
    expect(wallet.executeTransaction).toHaveBeenCalledWith(expect.objectContaining({ inputs: [marked.replace('aleox', 'aleo'), '1u64'] }))
    await expect(walletClient!.transfer({ to: marked, amount: 1n, visibility: 'private' })).rejects.toMatchObject({ code: 'public_delivery_required' })
    expect(wallet.executeTransaction).toHaveBeenCalledTimes(1)
  })
  it('refuses marked recipients when no resolver is configured', async () => {
    wallet.executeTransaction.mockClear()
    const { walletClient } = useVeilWallet()
    await expect(walletClient!.transfer({ to: marked, amount: 1n })).rejects.toThrow('paymentRecipients')
    expect(wallet.executeTransaction).not.toHaveBeenCalled()
  })
})
