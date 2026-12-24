import { describe, expect, it } from 'vitest'
import { getBase58Decoder } from '@solana/kit'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import { prepare } from '../../src/actions/prepare.js'
import { buildAleoHyperlaneTransferRemoteCall } from '../../src/builders/buildAleoHyperlaneTransferRemoteCall.js'
import { solanaRouteMetadata } from '../../src/protocols/hyperlane/solanaMetadata.js'
import { aleoAddressToBytes32 } from '../../src/utils/xreserve.js'
import snapshot from '../fixtures/jitosol-mainnet.json'
import ownerMetadata from '../fixtures/warp-owner-metadata-2026-12-07.json'

const registry = DEFAULT_BRIDGE_REGISTRY
const inbound = registry.routes.find(route => route.id === 'hyperlane:solana/jitosol->aleo/jitosol')!
const outbound = registry.routes.find(route => route.id === 'hyperlane:aleo/jitosol->solana/jitosol')!
const tokenAddress = '2Bwri3FCjx5wY9bqsGHXyfxRWo7NiByyyhsefjNGXTbf'
const token = Buffer.from(snapshot.solana.accounts[tokenAddress].data[0]!, 'base64')
const pubkey = (offset: number) => getBase58Decoder().decode(token.subarray(offset, offset + 32))

describe('jitoSOL mainnet deployment', () => {
  it('discovers both active directions and their 9-decimal assets', () => {
    expect(registry.getRoutes({ symbol: 'jitosol' }).map(route => route.id)).toEqual([inbound.id, outbound.id])
    expect(registry.getAssets({ symbol: 'jitoSOL' }).map(asset => [asset.id, asset.symbol, asset.decimals]))
      .toEqual([['aleo/jitosol', 'jitoSOL', 9], ['solana/jitosol', 'jitoSOL', 9]])
    expect([inbound.availability, outbound.availability]).toEqual(['active', 'active'])
  })

  it('matches the recorded Solana token plugin, mint, and escrow', () => {
    const metadata = solanaRouteMetadata(registry, prepare(registry, {
      source: { chain: 'solana', asset: 'jitosol' }, destination: { chain: 'aleo', asset: 'jitosol' },
      amount: '0.000000001', recipient: 'aleo1mx0tldt5qsqymn5a3whnmf9rx2whp837jjn0tvqgxqf86zg6dvyqnc8spm',
    }))
    // Offsets follow the pinned Borsh schema, including the absent custom ISM.
    expect(snapshot.solana.accounts[tokenAddress].owner).toBe(metadata.warpProgramAddress)
    expect(snapshot.solana.warpProgram.executable).toBe(true)
    expect(metadata.routerType).toBe('spl-collateral')
    if (metadata.routerType !== 'spl-collateral') throw new Error('Expected SPL collateral')
    expect(metadata.mailboxProgramAddress).toBe(pubkey(2))
    expect(token[67]).toBe(9)
    expect(token[68]).toBe(9)
    expect(token[102]).toBe(0) // Use the Solana Mailbox default ISM.
    expect(metadata.splTokenProgramAddress).toBe(pubkey(225))
    expect(metadata.collateralMintAddress).toBe(pubkey(257))
    expect(metadata.escrowPda).toBe(pubkey(289))
    const mint = snapshot.solana.accounts.J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn
    const escrow = snapshot.solana.accounts.F8sAgKcK5zR4UBhaC4XZv1BAyZJGmsB23FwwgZJ4YyaX
    expect(mint.owner).toBe(metadata.splTokenProgramAddress)
    expect(Buffer.from(mint.data[0]!, 'base64')[44]).toBe(9)
    expect(escrow.owner).toBe(metadata.splTokenProgramAddress)
    expect(getBase58Decoder().decode(Buffer.from(escrow.data[0]!, 'base64').subarray(0, 32)))
      .toBe(metadata.collateralMintAddress)
  })

  it('pins reciprocal routers and the exact deployed Aleo ABI inputs', () => {
    const asset = registry.assets.find(asset => asset.id === 'aleo/jitosol')!
    expect(token.readUInt32LE(189)).toBe(1634493807)
    expect(token.subarray(193, 225)).toEqual(Buffer.from(aleoAddressToBytes32(asset.locator!.tokenId!).slice(2), 'hex'))
    const remoteBytes = snapshot.aleo.remoteRouter.match(/\d+u8/g)!.map(value => Number.parseInt(value))
    expect(getBase58Decoder().decode(Uint8Array.from(remoteBytes))).toBe(inbound.metadata!.warpProgramAddress)
    const call = buildAleoHyperlaneTransferRemoteCall(registry, {
      plan: prepare(registry, {
        source: { chain: 'aleo', asset: 'jitosol' }, destination: { chain: 'solana', asset: 'jitosol' },
        amount: '0.000000001', recipient: '11111111111111111111111111111111',
      }),
      gasPaymentMicrocredits: 1n,
    })
    expect(outbound.metadata!.aleoAppMetadataReviewedAt).toBe(ownerMetadata.reviewedAt)
    expect(call.usesPlaceholderConfiguration).toBe(false)
    expect(call.placeholderFields).toEqual([])
    expect(call.inputs[0]!.toString().replace(/\s/g, '')).toBe(ownerMetadata.jitosol.appMetadata.replace(/\s/g, ''))
    expect(call.inputs[2]!.toString().replace(/\s/g, '')).toBe(snapshot.aleo.remoteRouter.replace(/\s/g, ''))
    expect(call.inputs[5]).toBe('1u128')
  })

  it('includes the deployed 400,000 overhead on the token gas limit of 60,000', () => {
    expect(inbound.metadata!.igpProgramAddress).toBe(pubkey(104))
    expect(token[136]).toBe(1) // OverheadIgp, rather than a terminal Igp.
    expect(inbound.metadata!.igpOverheadAccount).toBe(pubkey(137))
    expect(token.readUInt32LE(173)).toBe(1634493807)
    const baseGas = token.readBigUInt64LE(177)
    expect(baseGas).toBe(60_000n)
    const overhead = Buffer.from(snapshot.solana.overheadIgp.data[0]!, 'base64')
    expect(getBase58Decoder().decode(overhead.subarray(75, 107))).toBe(inbound.metadata!.igpAccount)
    const count = overhead.readUInt32LE(107)
    let gasOverhead: bigint | undefined
    for (let index = 0; index < count; index++) {
      const offset = 111 + index * 12
      if (overhead.readUInt32LE(offset) === 1634493807) gasOverhead = overhead.readBigUInt64LE(offset + 4)
    }
    expect(gasOverhead).toBe(400_000n)
    expect(inbound.metadata!.destinationGasAmount).toBe((baseGas + gasOverhead!).toString())
    expect(outbound.metadata!.aleoRemoteRouterGas).toBe('300000')
  })
})
