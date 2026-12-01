import { createMcpServer } from '@provablehq/veil-core/mcp'
import { describe, expect, it, vi } from 'vitest'
import { createWalletClient, custom, rpcAccount, type LocalAccount } from '@provablehq/veil-core'
import { createPaymentRecipientResolver } from '../src/paymentRecipientResolver.js'
import { parsePaymentRecipient } from '../src/paymentRecipient.js'
import { loadNetwork } from '../src/index.js'

const canonical = 'aleo1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'
const marked = 'aleox1ml2xr6fawppd6uaf8gn95uy2fpqqg8gk74k0lu8na7uvayk64v8qu8hw5u'
function rpc(paymentRecipients = createPaymentRecipientResolver()) {
  const request = vi.fn().mockResolvedValue('at1payment')
  const transport = custom({ request })
  transport.config.network = 'testnet'
  const client = createWalletClient({
    account: rpcAccount({ address: canonical, sign: async bytes => bytes, signMessage: async bytes => bytes }),
    transport, paymentRecipients,
  })
  return { client, request }
}

describe('ARC-0031 transfers', () => {
  it.each(['public', 'unshield'] as const)('permits %s funding and supplies canonical inputs', async visibility => {
    const { client, request } = rpc()
    await client.transfer({ to: marked, amount: 10n, visibility, ...(visibility === 'unshield' ? { record: 'private-record' } : {}) })
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({
      functionName: visibility === 'public' ? 'transfer_public' : 'transfer_private_to_public',
      inputs: visibility === 'public' ? [canonical, '10u64'] : ['private-record', canonical, '10u64'],
    }) }))
  })

  it.each(['private', 'shield'] as const)('refuses %s delivery without contacting the wallet', async visibility => {
    const { client, request } = rpc()
    await expect(client.transfer({ to: marked, amount: 1n, visibility })).rejects.toMatchObject({ code: 'public_delivery_required' })
    expect(request).not.toHaveBeenCalled()
  })

  it('refuses an unknown deployment and an unconfigured client before submission', async () => {
    const { client, request } = rpc()
    await expect(client.transfer({ to: marked, amount: 1n, asset: 'unreviewed.aleo' })).rejects.toMatchObject({ code: 'unknown_delivery' })
    const unconfigured = createWalletClient({ account: client.account as any, transport: client.transport })
    await expect(unconfigured.transfer({ to: marked, amount: 1n })).rejects.toThrow('paymentRecipients')
    await expect(unconfigured.transfer({ to: parsePaymentRecipient(marked), amount: 1n })).rejects.toThrow('paymentRecipients')
    await expect(client.transfer({ to: canonical, amount: 1n })).resolves.toBe('at1payment')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('requires an explicit native unshield record', async () => {
    const { client, request } = rpc()
    await expect(client.transfer({ to: marked, amount: 1n, visibility: 'unshield' })).rejects.toThrow('private credits record')
    expect(request).not.toHaveBeenCalled()
  })

  it('preserves canonical-address public requirements and rejects inconsistent stored identity', async () => {
    const { client, request } = rpc()
    const recipient = { ...parsePaymentRecipient(canonical), recipientRequirement: 'public' as const }
    await expect(client.transfer({ to: recipient, amount: 1n, visibility: 'private' })).rejects.toMatchObject({ code: 'public_delivery_required' })
    await expect(client.transfer({ to: { ...recipient, suppliedAddress: marked, canonicalAddress: 'aleo1invalid' }, amount: 1n })).rejects.toMatchObject({ code: 'invalid_recipient' })
    expect(request).not.toHaveBeenCalled()
  })

  it('accepts additional delivery only from an explicit network-specific policy', async () => {
    const { client, request } = rpc(createPaymentRecipientResolver({ getDelivery: context =>
      context.network === 'testnet' && context.program === 'reviewed.aleo' && context.function === 'transfer_public' ? 'public' : 'unknown',
    }))
    await client.transfer({ to: marked, amount: 1n, asset: 'reviewed.aleo', amountWidth: 'u128' })
    expect(request).toHaveBeenCalledTimes(1)
    client.transport.config.network = 'mainnet'
    await expect(client.transfer({ to: marked, amount: 1n, asset: 'reviewed.aleo' })).rejects.toMatchObject({ code: 'unknown_delivery' })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('rechecks delivery after proving and snapshots mutable caller instructions', async () => {
    const request = vi.fn().mockResolvedValue('at1payment')
    const transport = custom({ request }); transport.config.network = 'testnet'
    const recipient = { ...parsePaymentRecipient(marked) }
    const account: LocalAccount = { type: 'local', source: 'test', address: canonical, privateKey: 'key', viewKey: 'view', sign: async bytes => bytes, signMessage: async bytes => bytes }
    const buildTransaction = vi.fn(async () => {
      recipient.recipientRequirement = 'unspecified'
      recipient.canonicalAddress = 'aleo1changed'
      return { id: 'at1proof', type: 'execute' } as any
    })
    const client = createWalletClient({ account, transport, proving: { mode: 'local', buildTransaction }, paymentRecipients: createPaymentRecipientResolver({ getDelivery: context => context.network === 'testnet' ? 'public' : 'unknown' }) })
    await client.transfer({ to: recipient, amount: 1n, asset: 'reviewed.aleo' })
    expect(buildTransaction).toHaveBeenCalledWith(expect.objectContaining({ inputs: [canonical, '1u64'] }))
    request.mockClear()
    buildTransaction.mockImplementation(async () => {
      transport.config.network = 'mainnet'
      return { id: 'at1proof', type: 'execute' } as any
    })
    await expect(client.transfer({ to: marked, amount: 1n, asset: 'reviewed.aleo' })).rejects.toMatchObject({ code: 'unknown_delivery' })
    expect(request).not.toHaveBeenCalled()
  })

  it.each(['writeContract', 'executeContract', 'simulateContract'] as const)('rejects raw marked input in %s before external work', async action => {
    const { client, request } = rpc()
    await expect(client[action]({ program: 'credits.aleo', function: 'transfer_public', inputs: [marked, '1u64'] })).rejects.toThrow('raw calls')
    expect(request).not.toHaveBeenCalled()
  })

  it('carries restored recipients through agent/MCP execution', async () => {
    const { client, request } = rpc()
    const server = createMcpServer({ walletClient: client })
    const restored = JSON.parse(JSON.stringify(parsePaymentRecipient(marked)))
    await expect(server.handleToolCall('aleo_transfer', { to: restored, amount: '10' })).resolves.toEqual({ transactionId: 'at1payment' })
    await expect(server.handleToolCall('aleo_transfer', { to: restored, amount: '10', visibility: 'private' })).rejects.toMatchObject({ code: 'public_delivery_required' })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('configures recipient validation automatically for SDK clients', async () => {
    const sdk = await loadNetwork('testnet')
    const key = 'APrivateKey1zkp6aEqdUdRpZs1fnfGBEitWZNzxNhPz4kb2W382nuX8G42'
    const { walletClient } = sdk.createAleoClient({ privateKey: key })
    expect(walletClient.paymentRecipients).toBeDefined()
    await expect(walletClient.transfer({ to: marked, amount: 1n, visibility: 'private' })).rejects.toMatchObject({ code: 'public_delivery_required' })
  })
})
