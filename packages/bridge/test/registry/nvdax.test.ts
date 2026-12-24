import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { getBase58Decoder } from '@solana/kit'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import { prepare } from '../../src/actions/prepare.js'
import { buildAleoHyperlaneTransferRemoteCall } from '../../src/builders/buildAleoHyperlaneTransferRemoteCall.js'
import { solanaRouteMetadata } from '../../src/protocols/hyperlane/solanaMetadata.js'
import { buildTransferRemoteInstruction, deriveAssociatedTokenAddress } from '../../src/solana/transferRemote.js'
import { aleoAddressToBytes32 } from '../../src/utils/xreserve.js'
import snapshot from '../fixtures/nvdax-mainnet.json'
import ownerMetadata from '../fixtures/warp-owner-metadata-2026-12-07.json'

const registry = DEFAULT_BRIDGE_REGISTRY
const inbound = registry.routes.find(route => route.id === 'hyperlane:solana/nvdax->aleo/nvdax')!
const outbound = registry.routes.find(route => route.id === 'hyperlane:aleo/nvdax->solana/nvdax')!
const addresses = snapshot.solana.addresses
const accounts: Record<string, { data: string[]; owner: string; executable: boolean }> = snapshot.solana.accounts
const data = (address: string) => Buffer.from(accounts[address]!.data[0]!, 'base64')
const token = data(addresses.tokenPda)
const pubkey = (bytes: Uint8Array, offset: number) => getBase58Decoder().decode(bytes.subarray(offset, offset + 32))
const sender = 'D4jZ2sNktKgTrhWVMnjZb5BXP7MMh9N3y5ZLwkyKfozb'
const recipient = 'aleo1mx0tldt5qsqymn5a3whnmf9rx2whp837jjn0tvqgxqf86zg6dvyqnc8spm'
const deposit = () => prepare(registry, {
  source: { chain: 'solana', asset: 'nvdax' }, destination: { chain: 'aleo', asset: 'nvdax' },
  amount: '0.00000001', sender, recipient,
})

describe('NVDAx mainnet deployment', () => {
  it('discovers both active directions with eight-decimal assets', () => {
    expect(registry.getRoutes({ symbol: 'NVDAX' }).map(route => route.id)).toEqual([inbound.id, outbound.id])
    expect(registry.getAssets({ symbol: 'nvdax' }).map(asset => [asset.id, asset.decimals]))
      .toEqual([['aleo/nvdax', 8], ['solana/nvdax', 8]])
    expect([inbound.availability, outbound.availability]).toEqual(['active', 'active'])
    expect(() => prepare(registry, { source: { chain: 'solana', asset: 'nvdax' },
      destination: { chain: 'aleo', asset: 'nvdax' }, amount: '0.000000001', recipient })).toThrow(/fractional digits/i)
  })

  it('pins Token-2022 collateral to the recorded mint and initialized escrow', async () => {
    const metadata = solanaRouteMetadata(registry, deposit())
    expect(metadata.routerType).toBe('spl-collateral')
    if (metadata.routerType !== 'spl-collateral') throw new Error('Expected SPL collateral')
    expect(accounts[addresses.warpProgramAddress]!.executable).toBe(true)
    expect(accounts[addresses.tokenPda]!.owner).toBe(metadata.warpProgramAddress)
    expect(metadata.mailboxProgramAddress).toBe(pubkey(token, 2))
    expect([token[67], token[68]]).toEqual([8, 8])
    expect(metadata.splTokenProgramAddress).toBe(pubkey(token, 225))
    expect(metadata.collateralMintAddress).toBe(pubkey(token, 257))
    expect(metadata.escrowPda).toBe(pubkey(token, 289))
    expect(accounts[addresses.collateralMintAddress]!.owner).toBe(metadata.splTokenProgramAddress)
    expect(accounts[addresses.escrowPda]!.owner).toBe(metadata.splTokenProgramAddress)
    expect([data(addresses.collateralMintAddress)[44], data(addresses.collateralMintAddress)[45]])
      .toEqual([8, 1])
    expect(pubkey(data(addresses.escrowPda), 0)).toBe(metadata.collateralMintAddress)
    expect(pubkey(data(addresses.escrowPda), 32)).toBe(metadata.escrowPda)
    expect(data(addresses.escrowPda)[108]).toBe(1) // Initialized and unfrozen.
    const built = await buildTransferRemoteInstruction({ metadata, senderAddress: sender,
      uniqueMessageAddress: '11111111111111111111111111111111', recipientAleoAddress: recipient, amountLamports: 1n })
    expect(built.accounts.slice(-4).map(account => account.address)).toEqual([
      metadata.splTokenProgramAddress, metadata.collateralMintAddress,
      await deriveAssociatedTokenAddress(sender, metadata.collateralMintAddress, metadata.splTokenProgramAddress),
      metadata.escrowPda,
    ])
    expect(Buffer.from(built.data).readBigUInt64LE(45)).toBe(1n)
  })

  it('matches reciprocal enrollment and the exact Aleo transfer ABI', () => {
    expect(token.readUInt32LE(189)).toBe(1634493807)
    expect(token.subarray(193, 225)).toEqual(Buffer.from(aleoAddressToBytes32(snapshot.aleo.programAddress).slice(2), 'hex'))
    const remote = snapshot.aleo.remoteRouter.match(/\d+u8/g)!.map(value => Number.parseInt(value))
    expect(getBase58Decoder().decode(Uint8Array.from(remote))).toBe(addresses.warpProgramAddress)
    const call = buildAleoHyperlaneTransferRemoteCall(registry, {
      plan: prepare(registry, { source: { chain: 'aleo', asset: 'nvdax' },
        destination: { chain: 'solana', asset: 'nvdax' }, amount: '0.00000001', recipient: sender }),
      mode: 'signer', gasPaymentMicrocredits: 1n,
    })
    expect(call.program).toBe('hyp_warp_token_nvdax_v2.aleo')
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(outbound.metadata!.aleoAppMetadataReviewedAt).toBe(ownerMetadata.reviewedAt)
    expect(call.usesPlaceholderConfiguration).toBe(false)
    expect(call.placeholderFields).toEqual([])
    expect(call.inputs[0]!.toString().replace(/\s/g, '')).toBe(ownerMetadata.nvdax.appMetadata.replace(/\s/g, ''))
    expect(call.inputs[2]!.toString().replace(/\s/g, '')).toBe(snapshot.aleo.remoteRouter.replace(/\s/g, ''))
    expect(call.inputs[5]).toBe('1u128')
    expect(snapshot.aleo.warpTokenRole).toBe('3u16') // Minter and burner.
  })

  it('records a transferable mint without fees or active transfer-hook accounts', () => {
    const mint = data(addresses.collateralMintAddress)
    const extensions = new Map<number, Buffer>()
    // Token-2022 mint TLVs follow the padded base layout and account-type byte.
    for (let offset = 166; offset + 4 <= mint.length;) {
      const type = mint.readUInt16LE(offset)
      const length = mint.readUInt16LE(offset + 2)
      if (type === 0 && length === 0) break
      extensions.set(type, mint.subarray(offset + 4, offset + 4 + length))
      offset += 4 + length
    }
    expect(extensions.has(1)).toBe(false) // TransferFeeConfig is absent.
    expect(extensions.get(6)).toEqual(Buffer.from([1])) // DefaultAccountState is initialized.
    expect(extensions.get(14)!.subarray(32)).toEqual(Buffer.alloc(32)) // TransferHook program is unset.
    expect(extensions.get(26)![32]).toBe(0) // PausableConfig is unpaused.
    expect(extensions.has(25)).toBe(true) // Scaled UI amounts do not change raw mint units.
  })

  it('uses the recorded mailbox default ISM and current gas configuration', () => {
    expect(token[102]).toBe(0) // No route-specific ISM override.
    expect(pubkey(data(addresses.mailboxInboxPda), 6)).toBe(addresses.mailboxDefaultIsm)
    expect(accounts[addresses.mailboxDefaultIsm]!.executable).toBe(true)
    expect(inbound.metadata!.igpProgramAddress).toBe(pubkey(token, 104))
    expect(token[136]).toBe(1) // OverheadIgp wraps the terminal IGP.
    expect(inbound.metadata!.igpOverheadAccount).toBe(pubkey(token, 137))
    const overhead = data(addresses.igpOverheadAccount)
    expect(pubkey(overhead, 75)).toBe(inbound.metadata!.igpAccount)
    let gasOverhead: bigint | undefined
    for (let index = 0; index < overhead.readUInt32LE(107); index++) {
      const offset = 111 + index * 12
      if (overhead.readUInt32LE(offset) === 1634493807) gasOverhead = overhead.readBigUInt64LE(offset + 4)
    }
    expect(token.readUInt32LE(173)).toBe(1634493807)
    expect(token.readBigUInt64LE(177)).toBe(60_000n)
    expect(gasOverhead).toBe(400_000n)
    expect(inbound.metadata!.destinationGasAmount).toBe((60_000n + gasOverhead!).toString())
    expect(outbound.metadata!.aleoRemoteRouterGas).toBe('300000')
  })

  it('ties deployment provenance to the captured account bytes', () => {
    const bytes = readFileSync(new URL('../fixtures/nvdax-mainnet.json', import.meta.url))
    expect(inbound.metadata!.deploymentSnapshotSha256).toBe(createHash('sha256').update(bytes).digest('hex'))
    expect(outbound.metadata!.aleoProgramSha256).toBe(snapshot.aleo.programSha256)
    expect(outbound.metadata!.aleoTokenProgramEdition).toBe(snapshot.aleo.tokenProgramEdition)
    expect(outbound.metadata!.aleoTokenProgramSha256).toBe(snapshot.aleo.tokenProgramSha256)
  })
})
