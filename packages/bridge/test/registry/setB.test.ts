import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getBase58Decoder } from '@solana/kit'
import { DEFAULT_BRIDGE_REGISTRY as registry } from '../../src/registry/default.js'
import { prepare } from '../../src/actions/prepare.js'
import { buildAleoHyperlaneTransferRemoteCall } from '../../src/builders/buildAleoHyperlaneTransferRemoteCall.js'
import { solanaRouteMetadata } from '../../src/protocols/hyperlane/solanaMetadata.js'
import { buildTransferRemoteInstruction, deriveAssociatedTokenAddress } from '../../src/solana/transferRemote.js'
import { aleoAddressToBytes32 } from '../../src/utils/xreserve.js'
import hype from '../fixtures/hype-mainnet.json'
import paxg from '../fixtures/paxg-mainnet.json'
import tslax from '../fixtures/tslax-mainnet.json'
import spyx from '../fixtures/spyx-mainnet.json'
import qqqx from '../fixtures/qqqx-mainnet.json'
import ownerMetadata from '../fixtures/set-b-owner-metadata-2026-12-10.json'

const recipient = 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n'
const sender = 'D4jZ2sNktKgTrhWVMnjZb5BXP7MMh9N3y5ZLwkyKfozb'
const compact = (value: string) => value.replace(/\s/g, '')
const pubkey = (data: Uint8Array, offset: number) => getBase58Decoder().decode(data.subarray(offset, offset + 32))

for (const [key, snapshot, chains] of [
  ['hype', hype, ['hyperevm']],
  ['paxg', paxg, ['ethereum', 'solana']],
  ['tslax', tslax, ['solana']],
  ['spyx', spyx, ['solana']],
  ['qqqx', qqqx, ['solana']],
] as const) describe(`${key} deployment`, () => {
  it('discovers the enrolled directions with ARC-22 privacy and snapshot provenance', () => {
    expect(registry.getRoutes({ symbol: key.toUpperCase() }).map(route => route.id)).toEqual(
      chains.flatMap(chain => [`hyperlane:${chain}/${key}->aleo/${key}`, `hyperlane:aleo/${key}->${chain}/${key}`]),
    )
    expect(registry.assets.find(asset => asset.id === `aleo/${key}`)).toMatchObject({
      locator: { kind: 'aleo-program', value: `hyp_warp_token_${key}_v2.aleo`, tokenId: snapshot.aleo.programAddress },
      privacy: { kind: 'arc22', program: `shield_arc22_${key}.aleo`, freezelistProgram: 'shield_arc22_freezelist.aleo' },
    })
    const hash = createHash('sha256').update(readFileSync(new URL(`../fixtures/${key}-mainnet.json`, import.meta.url))).digest('hex')
    for (const route of registry.getRoutes({ symbol: key })) {
      expect(route.availability).toBe('active')
      expect(route.metadata!.deploymentSnapshotSha256).toBe(hash)
      expect(route.pauseSources!.slice(0, 2)).toEqual([
        { chainId: 'aleo', kind: 'aleo-mapping', program: `hyp_warp_token_${key}_v2.aleo`, mapping: 'pause__', key: 'false' },
        { chainId: 'aleo', kind: 'aleo-mapping', program: `shield_arc22_${key}.aleo`, mapping: 'pause__', key: 'false' },
      ])
    }
  })

  it.each(chains)('uses the pinned owner metadata and exact remote-router ABI for %s withdrawals', chain => {
    const plan = prepare(registry, { source: { chain: 'aleo', asset: key }, destination: { chain, asset: key },
      amount: '0.000001', recipient: chain === 'solana' ? sender : '0x0000000000000000000000000000000000000001' })
    const call = buildAleoHyperlaneTransferRemoteCall(registry, { plan, mode: 'signer', gasPaymentMicrocredits: 1n })
    const route = registry.routes.find(route => route.id === plan.route.id)!
    expect(call.program).toBe(`hyp_warp_token_${key}_v2.aleo`)
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(call.usesPlaceholderConfiguration).toBe(false)
    expect(call.placeholderFields).toEqual([])
    const expected = ownerMetadata[key]
    expect(compact(String(call.inputs[0]))).toBe(compact(expected.configuredAppMetadata))
    expect(route.metadata!.aleoTokenOwnerSource).toBe(expected.ownerSource)
    expect(route.metadata!.aleoTokenOwnerOverride).toBe(expected.ownerOverride)
    expect(route.metadata!.aleoAppMetadataReviewedAt).toBe(ownerMetadata.reviewedAt)
    const ownerSnapshot = readFileSync(new URL('../fixtures/set-b-owner-metadata-2026-12-10.json', import.meta.url))
    expect(route.metadata!.aleoOwnerMetadataSnapshotSha256).toBe(createHash('sha256').update(ownerSnapshot).digest('hex'))
    if (expected.ownerOverride) expect(compact(String(call.inputs[0]))).toBe(compact(snapshot.aleo.configuredAppMetadata))
    else expect(compact(String(call.inputs[0]))).toBe(compact(expected.appMetadata))
    const domain = `${route.metadata!.aleoDestinationDomain}u32`
    expect(compact(String(call.inputs[2]))).toBe(compact(snapshot.aleo.remoteRouters[domain as keyof typeof snapshot.aleo.remoteRouters]))
    expect(call.inputs[5]).toBe(`${10n ** BigInt(plan.sourceAsset.decimals - 6)}u128`)
    expect(route.metadata!.aleoProgramSha256).toBe(snapshot.aleo.programSha256)
    expect(route.metadata!.aleoTokenProgramEdition).toBe(snapshot.aleo.tokenProgramEdition)
    expect(route.metadata!.aleoTokenProgramSha256).toBe(snapshot.aleo.tokenProgramSha256)
  })
})

for (const [key, snapshot] of [['paxg', paxg], ['tslax', tslax], ['spyx', spyx], ['qqqx', qqqx]] as const) {
  const { addresses, accounts: captured } = snapshot.solana
  const accounts: Record<string, { data: string[]; owner: string; executable: boolean }> = captured
  const data = (address: string) => Buffer.from(accounts[address]!.data[0]!, 'base64')
  const token = data(addresses.tokenPda)
  const plan = () => prepare(registry, { source: { chain: 'solana', asset: key }, destination: { chain: 'aleo', asset: key },
    amount: '0.000001', sender, recipient })

  describe(`${key} Solana collateral`, () => {
    it('pins the initialized mint and escrow and builds the correct SPL instruction', async () => {
      const metadata = solanaRouteMetadata(registry, plan())
      if (metadata.routerType !== 'spl-collateral') throw new Error('Expected SPL collateral')
      expect(accounts[addresses.warpProgramAddress]!.executable).toBe(true)
      expect(accounts[addresses.tokenPda]!.owner).toBe(metadata.warpProgramAddress)
      expect(metadata.mailboxProgramAddress).toBe(pubkey(token, 2))
      expect([token[67], token[68]]).toEqual([plan().sourceAsset.decimals, plan().destinationAsset.decimals])
      // Borsh maps have variable length; PAXG also enrolls Ethereum.
      const plugin = snapshot.solana.pluginOffset
      expect(metadata.splTokenProgramAddress).toBe(pubkey(token, plugin))
      expect(metadata.collateralMintAddress).toBe(pubkey(token, plugin + 32))
      expect(metadata.escrowPda).toBe(pubkey(token, plugin + 64))
      expect(accounts[addresses.collateralMintAddress]!.owner).toBe(metadata.splTokenProgramAddress)
      expect(accounts[addresses.escrowPda]!.owner).toBe(metadata.splTokenProgramAddress)
      expect([data(addresses.collateralMintAddress)[44], data(addresses.collateralMintAddress)[45]])
        .toEqual([plan().sourceAsset.decimals, 1])
      expect(pubkey(data(addresses.escrowPda), 0)).toBe(metadata.collateralMintAddress)
      expect(pubkey(data(addresses.escrowPda), 32)).toBe(metadata.escrowPda)
      expect(data(addresses.escrowPda)[108]).toBe(1)
      const amount = 10n ** BigInt(plan().sourceAsset.decimals - 6)
      const built = await buildTransferRemoteInstruction({ metadata, senderAddress: sender,
        uniqueMessageAddress: '11111111111111111111111111111111', recipientAleoAddress: recipient, amountLamports: amount })
      expect(built.accounts.slice(-4).map(account => account.address)).toEqual([
        metadata.splTokenProgramAddress, metadata.collateralMintAddress,
        await deriveAssociatedTokenAddress(sender, metadata.collateralMintAddress, metadata.splTokenProgramAddress), metadata.escrowPda,
      ])
      expect(Buffer.from(built.data).readBigUInt64LE(45)).toBe(amount)
    })

    it('matches both enrollments and the gas and default ISM stored in account bytes', () => {
      let offset = 169
      const gas = new Map<number, bigint>()
      let count = token.readUInt32LE(offset); offset += 4
      for (let index = 0; index < count; index++, offset += 12) gas.set(token.readUInt32LE(offset), token.readBigUInt64LE(offset + 4))
      const routers = new Map<number, Buffer>()
      count = token.readUInt32LE(offset); offset += 4
      for (let index = 0; index < count; index++, offset += 36) routers.set(token.readUInt32LE(offset), token.subarray(offset + 4, offset + 36))
      expect(routers.get(1634493807)).toEqual(Buffer.from(aleoAddressToBytes32(snapshot.aleo.programAddress).slice(2), 'hex'))
      const remote = snapshot.aleo.remoteRouters['1399811149u32'].match(/\d+u8/g)!.map(value => Number.parseInt(value))
      expect(getBase58Decoder().decode(Uint8Array.from(remote))).toBe(addresses.warpProgramAddress)
      expect(token[102]).toBe(0)
      expect(pubkey(data(addresses.mailboxInboxPda), 6)).toBe(addresses.mailboxDefaultIsm)
      expect(accounts[addresses.mailboxDefaultIsm]!.executable).toBe(true)
      expect(pubkey(token, 104)).toBe(addresses.igpProgramAddress)
      expect(token[136]).toBe(1)
      expect(pubkey(token, 137)).toBe(addresses.igpOverheadAccount)
      const overhead = data(addresses.igpOverheadAccount)
      expect(pubkey(overhead, 75)).toBe(addresses.igpAccount)
      let extra: bigint | undefined
      for (let index = 0; index < overhead.readUInt32LE(107); index++) {
        const position = 111 + index * 12
        if (overhead.readUInt32LE(position) === 1634493807) extra = overhead.readBigUInt64LE(position + 4)
      }
      expect(extra).toBe(400_000n)
      const route = registry.routes.find(route => route.id === plan().route.id)!
      expect(route.metadata!.destinationGasAmount).toBe((gas.get(1634493807)! + extra!).toString())
    })

    it('records no active transfer hook, pause, or transfer fee in the Token-2022 mint', () => {
      const mint = data(addresses.collateralMintAddress)
      const extensions = new Map<number, Buffer>()
      for (let offset = 166; offset + 4 <= mint.length;) {
        const type = mint.readUInt16LE(offset), length = mint.readUInt16LE(offset + 2)
        if (type === 0 && length === 0) break
        extensions.set(type, mint.subarray(offset + 4, offset + 4 + length)); offset += 4 + length
      }
      expect(extensions.get(14)!.subarray(32)).toEqual(Buffer.alloc(32))
      if (key === 'paxg') {
        // PAXG has TransferFeeConfig, but both schedules charge zero basis points.
        expect(extensions.get(1)!.readUInt16LE(88)).toBe(0)
        expect(extensions.get(1)!.readUInt16LE(106)).toBe(0)
      } else {
        expect(extensions.has(1)).toBe(false)
        expect(extensions.get(6)).toEqual(Buffer.from([1]))
        expect(extensions.get(26)![32]).toBe(0)
        expect(extensions.has(25)).toBe(true)
      }
    })
  })
}

it('pins HYPE native and PAXG ERC-20 routers to the observed reciprocal EVM enrollments', () => {
  for (const [key, snapshot] of [['hype', hype], ['paxg', paxg]] as const) {
    const { evm } = snapshot
    const plan = prepare(registry, { source: { chain: evm.chain, asset: key }, destination: { chain: 'aleo', asset: key }, amount: '1', recipient })
    const metadata = registry.routes.find(route => route.id === plan.route.id)!.metadata!
    expect(metadata.sourceChainId).toBe(evm.chainId)
    expect(registry.chains.find(chain => chain.id === evm.chain)!.protocolDomains!.hyperlane).toBe(evm.chainId)
    expect(String(metadata.routerAddress).toLowerCase()).toBe(evm.routerAddress)
    expect(metadata.mailboxAddress).toBe(evm.mailboxAddress)
    expect(metadata.interchainSecurityModule).toBe(evm.interchainSecurityModule)
    expect(evm.remoteRouter).toBe(aleoAddressToBytes32(snapshot.aleo.programAddress))
    expect(metadata.routerType).toBe(key === 'hype' ? 'native' : 'collateral')
    expect(plan.sourceAsset.decimals).toBe(evm.decimals)
    if (key === 'paxg') expect(metadata.tokenAddress).toBe(paxg.evm.tokenAddress)
  }
})

it('enforces Solana PAXG precision in both directions while allowing Ethereum precision', () => {
  for (const reverse of [false, true]) {
    const source = { chain: reverse ? 'aleo' : 'solana', asset: 'paxg' }
    const destination = { chain: reverse ? 'solana' : 'aleo', asset: 'paxg' }
    const target = reverse ? sender : recipient
    expect(() => prepare(registry, { source, destination, amount: '0.0000001', recipient: target })).toThrow(/precision|fractional|represent/i)
    const plan = prepare(registry, { source, destination, amount: '0.000001', recipient: target })
    expect(plan.sourceAsset.decimals).toBe(reverse ? 18 : 6)
    expect(plan.destinationAsset.decimals).toBe(reverse ? 6 : 18)
  }
  expect(() => prepare(registry, { source: { chain: 'ethereum', asset: 'paxg' }, destination: { chain: 'aleo', asset: 'paxg' },
    amount: '0.000000000000000001', recipient })).not.toThrow()
})
