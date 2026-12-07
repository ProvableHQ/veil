import { describe, expect, it, vi } from 'vitest'
import type { Client } from '@provablehq/veil-core'
import { buildAleoHyperlaneTransferRemoteCall } from '../../src/builders/buildAleoHyperlaneTransferRemoteCall.js'
import {
  execute as executeAleoHyperlaneTransferRemote,
  quote as quoteAleoHyperlaneGasPayment,
} from '../../src/protocols/hyperlane/aleo.js'
import { prepare } from '../../src/actions/prepare.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import type { AleoWalletClient } from '../../src/types/aleo.js'
import warpMetadata from '../fixtures/warp-route-app-metadata.json'

const ROUTES = [
  ['hyperlane:aleo/eth->ethereum/eth', 'hyp_warp_token_eth_v2.aleo', '0x0000000000000000000000000000000000000001', false],
  ['hyperlane:aleo/wbtc->ethereum/wbtc', 'hyp_warp_token_wbtc_v2.aleo', '0x0000000000000000000000000000000000000001', false],
  ['hyperlane:aleo/usdt->ethereum/usdt', 'hyp_warp_token_usdt_v2.aleo', '0x0000000000000000000000000000000000000001', false],
  ['hyperlane:aleo/sol->solana/sol', 'hyp_warp_token_sol_v2.aleo', '11111111111111111111111111111111', false],
  ['hyperlane:aleo/usad->ethereum/usad', 'hyp_warp_token_usad_v2.aleo', '0x0000000000000000000000000000000000000001', true],
  ['hyperlane:aleo/bat->ethereum/bat', 'hyp_warp_token_bat_v2.aleo', '0x0000000000000000000000000000000000000001', false],
  ['hyperlane:aleo/usdg->ethereum/usdg', 'hyp_warp_token_usdg_v2.aleo', '0x0000000000000000000000000000000000000001', false],
  ['hyperlane:aleo/bat->solana/bat', 'hyp_warp_token_bat_v2.aleo', '11111111111111111111111111111111', false],
  ['hyperlane:aleo/usdg->solana/usdg', 'hyp_warp_token_usdg_v2.aleo', '11111111111111111111111111111111', false],
  ['hyperlane:aleo/zec->solana/zec', 'hyp_warp_token_zec_v2.aleo', '11111111111111111111111111111111', false],
  ['hyperlane:aleo/jitosol->solana/jitosol', 'hyp_warp_token_jitosol_v2.aleo', '11111111111111111111111111111111', false],
  ['hyperlane:aleo/nvdax->solana/nvdax', 'hyp_warp_token_nvdax_v2.aleo', '11111111111111111111111111111111', false],
] as const

const ETH_GAS_CONFIG_LITERAL = '{\n  gas_overhead: 159337u128,\n  exchange_rate: 402u128,\n  gas_price: 1000000000u128\n}'

function mappingClient(value: string | null): Client {
  return { request: vi.fn(async () => value) } as unknown as Client
}

function plan(routeId: string = ROUTES[0][0], recipient: string = ROUTES[0][2]) {
  const route = DEFAULT_BRIDGE_REGISTRY.routes.find((candidate) => candidate.id === routeId)!
  const source = DEFAULT_BRIDGE_REGISTRY.assets.find((asset) => asset.id === route.sourceAssetId)!
  const destination = DEFAULT_BRIDGE_REGISTRY.assets.find((asset) => asset.id === route.destinationAssetId)!
  return prepare(DEFAULT_BRIDGE_REGISTRY, {
    source: { chain: source.chainId, asset: source.key },
    destination: { chain: destination.chainId, asset: destination.key },
    bridgeProtocol: route.protocol,
    amount: '1',
    recipient,
  })
}

describe('Aleo Hyperlane transfer_remote', () => {
  it.each([ROUTES[5], ROUTES[6], ROUTES[7], ROUTES[8], ROUTES[9], ROUTES[10], ROUTES[11]] as const)(
    'matches the reviewed on-chain app metadata for %s', (routeId, program, recipient) => {
      const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, { plan: plan(routeId, recipient) })
      expect((call.inputs[0] as string).replace(/\s/g, '')).toBe(warpMetadata[program].metadata.replace(/\s/g, ''))
    },
  )

  it.each(ROUTES)('constructs all seven inputs for %s', (routeId, program, recipient, placeholder) => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(routeId, recipient),
    })
    expect(call).toMatchObject({
      routeId,
      program,
      function: 'transfer_remote',
      usesPlaceholderConfiguration: placeholder,
    })
    expect(call.inputs).toHaveLength(7)
    expect(call.inputs[1]).toBe('{ default_hook: aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74, required_hook: aleo1yxevh9qgxehej46j7vueplwjcpfdfml2dje3ey4ukzknx7wzasgqnxgq82 }')
    expect(call.inputs[6]).toContain('amount: 0u64')
    expect((call.inputs[6] as string).match(/spender:/g)).toHaveLength(4)
    expect(call.placeholderFields).not.toContain('aleoMailboxDefaultHook')
    expect(call.placeholderFields).not.toContain('aleoMailboxRequiredHook')
  })

  it('derives the EVM recipient while retaining deterministic dummy router values', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(ROUTES[4][0], ROUTES[4][2]),
    })
    expect(call.inputs[3]).toBe('1u32')
    expect(call.inputs[4]).toBe('[0u128, 1329227995784915872903807060280344576u128]')
    expect(call.inputs[5]).toBe('1000000u128')
    expect(call.inputs[2]).toContain('gas: 0u128')
    expect(call.placeholderFields).not.toContain('aleoRecipient')
  })

  it('uses verified ETH app metadata and remote router configuration', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(ROUTES[0][0], ROUTES[0][2]),
      mode: 'signer',
    })
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(call.inputs[0]).toBe('{ token_type: 1u8, token_owner: aleo1wq6f6qdqya44avznygz5hae40u3mjg64w0r93a4qfu4utpf8cg9q566f4r, ism: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, hook: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, token_id: 133188123661477349522757068766864658505569365361420630212878794317749195359field, local_decimals: 18u8, remote_decimals: 18u8 }')
    expect(call.inputs[2]).toBe('{ domain: 1u32, recipient: [0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 56u8, 212u8, 71u8, 105u8, 79u8, 92u8, 31u8, 119u8, 58u8, 227u8, 19u8, 44u8, 249u8, 59u8, 243u8, 11u8, 126u8, 193u8, 250u8, 90u8], gas: 44000u128 }')
    expect(call.inputs[4]).toBe('[0u128, 1329227995784915872903807060280344576u128]')
    expect(call.placeholderFields).toEqual(['aleoAllowanceAmount0'])
  })

  it('uses verified WBTC app metadata while retaining unresolved route fields', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(ROUTES[1][0], ROUTES[1][2]),
      mode: 'signer',
    })
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(call.inputs[0]).toBe('{ token_type: 1u8, token_owner: aleo14jauje2a5sncm9u5t3mt6qqv3eq2hatkddskccs0dvsy35a0x58q0d6f95, ism: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, hook: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, token_id: 1505227928464760254508513036497943623956572091841806589002910775534260084309field, local_decimals: 8u8, remote_decimals: 8u8 }')
    expect(call.inputs[2]).toBe('{ domain: 1u32, recipient: [0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 32u8, 205u8, 200u8, 87u8, 120u8, 183u8, 50u8, 7u8, 63u8, 126u8, 236u8, 239u8, 61u8, 242u8, 92u8, 13u8, 49u8, 15u8, 135u8, 114u8], gas: 68000u128 }')
    expect(call.placeholderFields).not.toContain('aleoTokenType')
    expect(call.placeholderFields).not.toContain('aleoTokenOwner')
    expect(call.placeholderFields).not.toContain('aleoIsm')
    expect(call.placeholderFields).not.toContain('aleoHook')
    expect(call.placeholderFields).not.toContain('aleoTokenId')
    expect(call.placeholderFields).toEqual(['aleoAllowanceAmount0'])
    expect(call.usesPlaceholderConfiguration).toBe(false)
  })

  it('uses verified USDT metadata, scaling, and the Ethereum remote router', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(ROUTES[2][0], ROUTES[2][2]),
      mode: 'signer',
    })
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(call.inputs[0]).toBe('{ token_type: 1u8, token_owner: aleo1l3gwacmjruxryy9c7c4fn0acyzprf29hucrvthw7f63lpyhd5y9srydq8z, ism: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, hook: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, token_id: 8295938150000417034830036849466229528602563851235385582732969109393809606969field, local_decimals: 6u8, remote_decimals: 18u8 }')
    expect(call.inputs[2]).toBe('{ domain: 1u32, recipient: [0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 60u8, 32u8, 100u8, 215u8, 142u8, 69u8, 120u8, 232u8, 249u8, 54u8, 227u8, 219u8, 66u8, 174u8, 240u8, 68u8, 227u8, 63u8, 191u8, 49u8], gas: 68000u128 }')
    expect(call.placeholderFields).toEqual(['aleoAllowanceAmount0'])
  })

  it('uses verified SOL metadata and the Solana remote router', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(ROUTES[3][0], ROUTES[3][2]),
      mode: 'signer',
    })
    expect(call.function).toBe('transfer_remote_as_signer')
    expect(call.inputs[0]).toBe('{ token_type: 1u8, token_owner: aleo1wr8rfr4ggedjxtg5e23s38zqkgy2j05uc9l8t4akjp5zcw3levpswkwk45, ism: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, hook: aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc, token_id: 6148061383892805373029428966764338809222769879628268522058032128225601478383field, local_decimals: 9u8, remote_decimals: 9u8 }')
    expect(call.inputs[2]).toBe('{ domain: 1399811149u32, recipient: [112u8, 4u8, 72u8, 22u8, 219u8, 143u8, 68u8, 202u8, 21u8, 197u8, 236u8, 182u8, 198u8, 142u8, 52u8, 96u8, 142u8, 38u8, 51u8, 113u8, 116u8, 143u8, 96u8, 123u8, 104u8, 126u8, 97u8, 73u8, 7u8, 6u8, 211u8, 122u8], gas: 300000u128 }')
    expect(call.inputs[3]).toBe('1399811149u32')
    expect(call.inputs[4]).toBe('[0u128, 0u128]')
    expect(call.placeholderFields).toEqual(['aleoAllowanceAmount0'])
  })

  it('rejects unknown transfer modes', () => {
    expect(() => buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(),
      mode: 'unknown' as 'caller',
    })).toThrow(/Unsupported Aleo Hyperlane transfer mode/)
  })

  it('embeds the live gas payment and clears the allowance placeholder', () => {
    const call = buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(),
      mode: 'signer',
      gasPaymentMicrocredits: 8174147n,
    })
    expect(call.inputs[6]).toContain('amount: 8174147u64')
    expect(call.placeholderFields).toEqual([])
  })

  it('rejects a gas payment outside the positive u64 range', () => {
    expect(() => buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(),
      gasPaymentMicrocredits: 0n,
    })).toThrow(/positive u64/)
    expect(() => buildAleoHyperlaneTransferRemoteCall(DEFAULT_BRIDGE_REGISTRY, {
      plan: plan(),
      gasPaymentMicrocredits: 1n << 64n,
    })).toThrow(/positive u64/)
  })

  it('refuses placeholder submission before invoking the Aleo wallet', async () => {
    const executeTransaction = vi.fn<AleoWalletClient['executeTransaction']>()
    await expect(executeAleoHyperlaneTransferRemote(
      DEFAULT_BRIDGE_REGISTRY,
      { executeTransaction },
      { plan: plan(ROUTES[4][0], ROUTES[4][2]), gasPaymentMicrocredits: 1n },
    )).rejects.toThrow(/non-executable placeholder configuration/)
    expect(executeTransaction).not.toHaveBeenCalled()
  })

  it('also requires an active route after placeholder replacement', async () => {
    const executeTransaction = vi.fn<AleoWalletClient['executeTransaction']>()
    const registry = {
      ...DEFAULT_BRIDGE_REGISTRY,
      routes: DEFAULT_BRIDGE_REGISTRY.routes.map((route) => route.id === ROUTES[4][0]
        ? { ...route, metadata: { ...route.metadata, aleoPlaceholderConfiguration: false } }
        : route),
    }
    const replacementPlan = prepare(registry, {
      source: { chain: 'aleo', asset: 'usad' },
      destination: { chain: 'ethereum', asset: 'usad' },
      bridgeProtocol: 'hyperlane',
      amount: '1',
      recipient: ROUTES[4][2],
    })
    await expect(executeAleoHyperlaneTransferRemote(
      registry,
      { executeTransaction },
      { plan: replacementPlan, gasPaymentMicrocredits: 1n },
    )).rejects.toThrow(/route is not active/)
    expect(executeTransaction).not.toHaveBeenCalled()
  })

  it('refuses active-route submission without a live gas payment', async () => {
    const executeTransaction = vi.fn<AleoWalletClient['executeTransaction']>()
    await expect(executeAleoHyperlaneTransferRemote(
      DEFAULT_BRIDGE_REGISTRY,
      { executeTransaction },
      { plan: plan() },
    )).rejects.toThrow(/requires a live hook gas payment/)
    expect(executeTransaction).not.toHaveBeenCalled()
  })

  it('submits an active route with the quoted gas payment', async () => {
    const executeTransaction = vi.fn<AleoWalletClient['executeTransaction']>()
      .mockResolvedValue('at1transaction')
    const result = await executeAleoHyperlaneTransferRemote(
      DEFAULT_BRIDGE_REGISTRY,
      { executeTransaction },
      { plan: plan(), mode: 'signer', gasPaymentMicrocredits: 8174147n },
    )
    expect(result.transactionId).toBe('at1transaction')
    expect(result.receipt.status).toBe('SOURCE_CONFIRMING')
    const submitted = executeTransaction.mock.calls[0]![0]
    expect(submitted.function).toBe('transfer_remote_as_signer')
    expect(submitted.inputs[6]).toContain('amount: 8174147u64')
  })
})

describe('quoteAleoHyperlaneGasPayment', () => {
  it('reproduces the pinned sample transfer payment from the oracle values', async () => {
    const quote = await quoteAleoHyperlaneGasPayment(
      DEFAULT_BRIDGE_REGISTRY,
      mappingClient(ETH_GAS_CONFIG_LITERAL),
      { routeId: ROUTES[0][0] },
    )
    expect(quote).toEqual({
      routeId: ROUTES[0][0],
      gasLimit: 44000n,
      gasOverhead: 159337n,
      gasPrice: 1000000000n,
      exchangeRate: 402n,
      paymentMicrocredits: 8174147n,
      executionFeeMicrocredits: null,
      totalMicrocredits: null,
    })
  })

  it('fails closed when the gas configuration is absent', async () => {
    await expect(quoteAleoHyperlaneGasPayment(
      DEFAULT_BRIDGE_REGISTRY,
      mappingClient(null),
      { routeId: ROUTES[0][0] },
    )).rejects.toThrow(/gas configuration is missing/)
  })

  it('fails closed when the oracle is unpriced', async () => {
    await expect(quoteAleoHyperlaneGasPayment(
      DEFAULT_BRIDGE_REGISTRY,
      mappingClient('{ gas_overhead: 0u128, exchange_rate: 0u128, gas_price: 0u128 }'),
      { routeId: ROUTES[0][0] },
    )).rejects.toThrow(/unpriced/)
  })

  it('rejects EVM-origin routes', async () => {
    await expect(quoteAleoHyperlaneGasPayment(
      DEFAULT_BRIDGE_REGISTRY,
      mappingClient(ETH_GAS_CONFIG_LITERAL),
      { routeId: 'hyperlane:ethereum/eth->aleo/eth' },
    )).rejects.toThrow(/require an Aleo source asset/)
  })
})
