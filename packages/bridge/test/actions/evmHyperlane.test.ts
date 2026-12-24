import { execute } from '../../src/actions/execute.js'
import { withPrivateMint, COMMITMENT_HEX } from '../fixtures/privateHyperlane.js'
import {
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  encodeFunctionResult,
  getAddress,
  parseAbi,
  zeroAddress,
  type Address,
  type Hash,
  type Hex,
} from 'viem'
import { describe, expect, it, vi } from 'vitest'
import {
  execute as executeEvmHyperlaneTransfer,
  quote as quoteEvmHyperlaneTransfer,
} from '../../src/protocols/hyperlane/evm.js'
import { quote } from '../../src/actions/quote.js'
import { getStatus } from '../../src/actions/getStatus.js'
import { recover } from '../../src/actions/recover.js'
import { resume } from '../../src/actions/resume.js'
import { createBridgeCheckpoint } from '../../src/actions/createBridgeCheckpoint.js'
import { prepare } from '../../src/actions/prepare.js'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import { createEvmClient, evmCustom, evmProvider } from '../../src/connections/evm.js'
import type { BridgeReceipt } from '../../src/types/protocol.js'
import { aleoAddressToBytes32 } from '../../src/utils/xreserve.js'

const ACCOUNT = getAddress('0x0000000000000000000000000000000000000001')
const RECIPIENT = '0x20e3629764d5338f74bee96675801b1fb29d1fc68b177668f9175708bef84311'
const ALEO_RECIPIENT = 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n'
const MESSAGE_ID = `0x${'ab'.repeat(32)}` as Hash
const RECOVERED_MESSAGE_ID = `0x${'cd'.repeat(32)}` as Hash
const RECOVERED_TX_HASH = `0x${'44'.repeat(32)}` as Hash
const WBTC = getAddress('0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599')
const USDT = getAddress('0xdAC17F958D2ee523a2206206994597C13D831ec7')
const ABI = parseAbi([
  'function quoteTransferRemote(uint32 destination, bytes32 recipient, uint256 amount) view returns ((address token, uint256 amount)[] quotes)',
  'function transferRemote(uint32 destination, bytes32 recipient, uint256 amount) payable returns (bytes32 messageId)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'event DispatchId(bytes32 indexed messageId)',
  'event SentTransferRemote(uint32 indexed destination, bytes32 indexed recipient, uint256 amount)',
])

type SentTransaction = {
  from: Address
  to: Address
  data: Hex
  value?: Hex | undefined
}

function plan(routeId: string, amount: string) {
  const route = DEFAULT_BRIDGE_REGISTRY.routes.find((candidate) => candidate.id === routeId)!
  const source = DEFAULT_BRIDGE_REGISTRY.assets.find((asset) => asset.id === route.sourceAssetId)!
  const destination = DEFAULT_BRIDGE_REGISTRY.assets.find((asset) => asset.id === route.destinationAssetId)!
  return prepare(DEFAULT_BRIDGE_REGISTRY, {
    source: { chain: source.chainId, asset: source.key },
    destination: { chain: destination.chainId, asset: destination.key },
    bridgeProtocol: route.protocol,
    amount,
    recipient: ALEO_RECIPIENT,
    sender: ACCOUNT,
  })
}

function executor(options: {
  token?: Address | undefined
  amount: bigint
  nativeValue: bigint
  allowance?: bigint | undefined
  receipt?: 'confirmed' | 'pending' | undefined
  chainId?: number | undefined
}) {
  const sent: SentTransaction[] = []
  const hashes: Hash[] = []
  const request = async ({ method, params }: { method: string, params?: readonly unknown[] | Record<string, unknown> }) => {
      if (method === 'eth_chainId') return `0x${(options.chainId ?? 1).toString(16)}`
      if (method === 'eth_call') {
        const call = (params as readonly [{ to: Address, data: Hex }])[0]
        const decoded = decodeFunctionData({ abi: ABI, data: call.data })
        if (decoded.functionName === 'quoteTransferRemote') {
          return encodeFunctionResult({
            abi: ABI,
            functionName: 'quoteTransferRemote',
            result: options.token
              ? [
                  { token: zeroAddress, amount: options.nativeValue },
                  { token: options.token, amount: options.amount },
                ]
              : [{ token: zeroAddress, amount: options.nativeValue }],
          })
        }
        if (decoded.functionName === 'allowance') {
          return encodeFunctionResult({
            abi: ABI,
            functionName: 'allowance',
            result: options.allowance ?? 0n,
          })
        }
        throw new Error(`Unexpected eth_call ${decoded.functionName}`)
      }
      if (method === 'eth_sendTransaction') {
        sent.push((params as readonly [SentTransaction])[0])
        const hash = `0x${(sent.length).toString(16).padStart(64, '0')}` as Hash
        hashes.push(hash)
        return hash
      }
      if (method === 'eth_getTransactionReceipt') {
        if (options.receipt === 'pending') return null
        const hash = (params as readonly [Hash])[0]
        const isLast = hash === hashes.at(-1)
        return {
          status: '0x1',
          transactionHash: hash,
          blockNumber: '0x64',
          logs: isLast && sent.at(-1)?.to.toLowerCase() !== options.token?.toLowerCase()
            ? [{ data: '0x', topics: encodeEventTopics({ abi: ABI, eventName: 'DispatchId', args: { messageId: MESSAGE_ID } }) }]
            : [],
        }
      }
      if (method === 'eth_getLogs') return []
      throw new Error(`Unexpected RPC method ${method}`)
  }
  const bridgeExecutor = createEvmClient({
    transport: evmCustom(request),
    account: evmProvider({ request }, { account: ACCOUNT }),
  }) as Required<ReturnType<typeof createEvmClient>>
  return { bridgeExecutor, sent }
}

describe('Ethereum Hyperlane actions', () => {
  it.each([
    ['hype', 'hyperevm', 999, undefined],
    ['paxg', 'ethereum', 1, '0x45804880De22913dAFE09f4980848ECE6EcbAf78'],
  ] as const)('quotes and dispatches %s through its configured EVM chain', async (asset, chain, chainId, token) => {
    const transferPlan = plan(`hyperlane:${chain}/${asset}->aleo/${asset}`, '0.0000000000000001')
    const { bridgeExecutor, sent } = executor({ amount: 100n, nativeValue: token ? 50_000n : 50_100n, chainId, token })
    const result = await quote(DEFAULT_BRIDGE_REGISTRY, { [chain]: bridgeExecutor }, {
      source: { chain, asset }, destination: { chain: 'aleo', asset }, amount: transferPlan.amountIn,
      sender: ACCOUNT, recipient: ALEO_RECIPIENT,
    })
    if (result.kind !== 'evm-hyperlane') throw new Error('Expected EVM quote')
    expect(result.sourceChainId).toBe(chainId)
    expect(result.amountAtomic).toBe(100n)
    expect(result.nativeFeeAtomic).toBe(50_000n)
    expect(result.tokenAddress).toBe(token)
    const execution = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan, recipientBytes32: RECIPIENT,
    })
    expect(sent).toHaveLength(token ? 2 : 1)
    const dispatch = sent.at(-1)!
    expect(dispatch.to.toLowerCase()).toBe(String(DEFAULT_BRIDGE_REGISTRY.routes.find(route => route.id === transferPlan.route.id)!.metadata!.routerAddress).toLowerCase())
    expect(decodeFunctionData({ abi: ABI, data: dispatch.data })).toMatchObject({
      functionName: 'transferRemote', args: [1634493807, RECIPIENT, 100n],
    })
    expect(execution.receipt.status).toBe('DELIVERY_PENDING')
  })

  it('derives the Hyperlane recipient bytes from the prepared Aleo address', async () => {
    const params = {
      source: { chain: 'ethereum', asset: 'eth' },
      destination: { chain: 'aleo', asset: 'eth' },
      amount: '0.0000000000000001',
      recipient: 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n',
      sender: ACCOUNT,
    }
    const { bridgeExecutor } = executor({ amount: 100n, nativeValue: 69_000_000_000_101n })

    const result = await quote(DEFAULT_BRIDGE_REGISTRY, { ethereum: bridgeExecutor }, params)

    expect(result.kind).toBe('evm-hyperlane')
    if (result.kind !== 'evm-hyperlane') throw new Error(`Unexpected quote kind: ${result.kind}`)
    expect(result.recipientBytes32).toBe('0xb102e0d37e02ec5dbba2460287ac07ef7ea8ee636392ce235402308299901811')
  })

  it('quotes and dispatches native ETH without an approval', async () => {
    const transferPlan = plan('hyperlane:ethereum/eth->aleo/eth', '0.0000000000000001')
    const { bridgeExecutor, sent } = executor({ amount: 100n, nativeValue: 69_000_000_000_101n })

    const quote = await quoteEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })
    expect(quote.amountAtomic).toBe(100n)
    expect(quote.nativeFeeAtomic).toBe(69_000_000_000_001n)

    const result = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.value).toBe('0x3ec1507d5065')
    expect(decodeFunctionData({ abi: ABI, data: sent[0]!.data }).functionName).toBe('transferRemote')
    expect(result.receipt.status).toBe('DELIVERY_PENDING')
    expect(result.receipt.messageId).toBe(MESSAGE_ID)
  })

  it('approves WBTC before transferRemote when allowance is insufficient', async () => {
    const transferPlan = plan('hyperlane:ethereum/wbtc->aleo/wbtc', '0.001')
    const { bridgeExecutor, sent } = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 0n,
    })

    const result = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })

    expect(sent).toHaveLength(2)
    expect(sent[0]!.to).toBe(WBTC)
    expect(decodeFunctionData({ abi: ABI, data: sent[0]!.data })).toMatchObject({
      functionName: 'approve',
      args: [getAddress('0x20CDC85778b732073F7EecEF3DF25c0d310f8772'), 100_000n],
    })
    expect(decodeFunctionData({ abi: ABI, data: sent[1]!.data })).toMatchObject({
      functionName: 'transferRemote',
      args: [1_634_493_807, RECIPIENT, 100_000n],
    })
    expect(sent[1]!.value).toBe('0xc350')
    expect(result.approvalTxIds).toHaveLength(1)
  })

  it('resets a non-zero USDT allowance before setting the required amount', async () => {
    const transferPlan = plan('hyperlane:ethereum/usdt->aleo/usdt', '1')
    const { bridgeExecutor, sent } = executor({
      token: USDT,
      amount: 1_000_000n,
      nativeValue: 50_000n,
      allowance: 1n,
    })

    await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })

    expect(sent).toHaveLength(3)
    expect(decodeFunctionData({ abi: ABI, data: sent[0]!.data })).toMatchObject({
      functionName: 'approve',
      args: [getAddress('0x3C2064D78e4578E8F936E3db42aEF044E33FBF31'), 0n],
    })
    expect(decodeFunctionData({ abi: ABI, data: sent[1]!.data })).toMatchObject({
      functionName: 'approve',
      args: [getAddress('0x3C2064D78e4578E8F936E3db42aEF044E33FBF31'), 1_000_000n],
    })
  })

  it('skips approval when the current WBTC allowance covers the quote', async () => {
    const transferPlan = plan('hyperlane:ethereum/wbtc->aleo/wbtc', '0.001')
    const { bridgeExecutor, sent } = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 100_000n,
    })
    const result = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })
    expect(sent).toHaveLength(1)
    expect(result.approvalTxIds).toEqual([])
  })

  it('returns resumable approval state when confirmation times out', async () => {
    const transferPlan = plan('hyperlane:ethereum/wbtc->aleo/wbtc', '0.001')
    const { bridgeExecutor, sent } = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 0n,
      receipt: 'pending',
    })
    const result = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
      confirmationTimeoutMs: 0,
      pollingIntervalMs: 0,
    })
    expect(sent).toHaveLength(1)
    expect(result.receipt.status).toBe('SOURCE_APPROVAL_PENDING')
    expect(result.receipt.sourceTxId).toBeUndefined()
    expect(result.receipt.protocolState.approvalTxIds).toEqual(result.approvalTxIds)
  })

  it('resumes a recovered approval at the Hyperlane dispatch boundary', async () => {
    const transferPlan = plan('hyperlane:ethereum/wbtc->aleo/wbtc', '0.001')
    const pendingExecutor = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 0n,
      receipt: 'pending',
    })
    const pending = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, pendingExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
      confirmationTimeoutMs: 0,
      pollingIntervalMs: 0,
    })
    const checkpoint = createBridgeCheckpoint(transferPlan, pending.receipt)
    const confirmedExecutor = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 100_000n,
    })
    const progress = await recover(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: confirmedExecutor.bridgeExecutor },
      globalThis.fetch,
      { checkpoint },
    )
    if (progress.next !== 'resume') throw new Error(`Expected resume, received ${progress.next}`)

    const resumed = await resume(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: confirmedExecutor.bridgeExecutor },
      { progress },
    )

    expect(resumed.kind).toBe('evm-hyperlane')
    expect(resumed.receipt.status).toBe('DELIVERY_PENDING')
    expect(confirmedExecutor.sent).toHaveLength(1)
    expect(decodeFunctionData({ abi: ABI, data: confirmedExecutor.sent[0]!.data }).functionName).toBe('transferRemote')
  })

  it('finds a matching Hyperlane dispatch immediately before resume instead of submitting another transfer', async () => {
    const transferPlan = plan('hyperlane:ethereum/wbtc->aleo/wbtc', '0.001')
    const pendingExecutor = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 0n,
      receipt: 'pending',
    })
    const pending = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, pendingExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
      confirmationTimeoutMs: 0,
      pollingIntervalMs: 0,
    })
    const checkpoint = createBridgeCheckpoint(transferPlan, pending.receipt)
    const confirmedExecutor = executor({
      token: WBTC,
      amount: 100_000n,
      nativeValue: 50_000n,
      allowance: 100_000n,
    })
    const progress = await recover(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: confirmedExecutor.bridgeExecutor },
      globalThis.fetch,
      { checkpoint },
    )
    if (progress.next !== 'resume') throw new Error(`Expected resume, received ${progress.next}`)

    const router = getAddress('0x20CDC85778b732073F7EecEF3DF25c0d310f8772')
    const recoveredRecipient = aleoAddressToBytes32(ALEO_RECIPIENT)
    const dispatchLog = {
      address: router,
      blockNumber: 101n,
      transactionHash: RECOVERED_TX_HASH,
      logIndex: 4,
      topics: encodeEventTopics({
        abi: ABI,
        eventName: 'SentTransferRemote',
        args: { destination: 1_634_493_807, recipient: recoveredRecipient },
      }),
      data: encodeAbiParameters([{ type: 'uint256' }], [100_000n]),
    }
    const messageLog = {
      address: getAddress('0xc005dc82818d67AF737725bD4bf75435d065D239'),
      blockNumber: 101n,
      transactionHash: RECOVERED_TX_HASH,
      logIndex: 5,
      data: '0x' as Hex,
      topics: encodeEventTopics({ abi: ABI, eventName: 'DispatchId', args: { messageId: RECOVERED_MESSAGE_ID } }),
    }
    const getLogs = vi.fn(async () => [dispatchLog])
    const getTransaction = vi.fn(async () => ({
        hash: RECOVERED_TX_HASH,
        blockNumber: 101n,
        from: ACCOUNT,
        to: router,
        input: '0x',
      }))
    Object.assign(confirmedExecutor.bridgeExecutor.publicClient, {
      getLogs,
      getTransaction,
      getTransactionReceipt: async () => ({
        status: 'success',
        transactionHash: RECOVERED_TX_HASH,
        blockNumber: 101n,
        logs: [dispatchLog, messageLog],
      }),
    })

    const resumed = await resume(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: confirmedExecutor.bridgeExecutor },
      { progress },
    )

    expect(progress.receipt.protocolState.sourceSender).toBe(ACCOUNT)
    expect(getLogs).toHaveBeenCalledOnce()
    expect(getTransaction).toHaveBeenCalledWith(RECOVERED_TX_HASH)
    expect(resumed).toMatchObject({
      kind: 'evm-hyperlane',
      receipt: {
        status: 'DELIVERY_PENDING',
        sourceTxId: RECOVERED_TX_HASH,
        messageId: RECOVERED_MESSAGE_ID,
      },
    })
    expect(confirmedExecutor.sent).toHaveLength(0)
  })

  it('checkpoints dispatch before confirmation and resumes without resubmitting', async () => {
    const transferPlan = plan('hyperlane:ethereum/eth->aleo/eth', '0.0000000000000001')
    const pendingExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n, receipt: 'pending' })
    const checkpoints: BridgeReceipt[] = []

    const pending = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, pendingExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
      confirmationTimeoutMs: 0,
      onSubmitted(receipt) { checkpoints.push(receipt) },
    })

    expect(checkpoints).toEqual([pending.receipt])
    expect(pending.receipt.status).toBe('SOURCE_CONFIRMING')
    expect(pendingExecutor.sent).toHaveLength(1)

    const resumedExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n })
    const resumed = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, resumedExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
      resume: pending.receipt,
    })

    expect(resumed.receipt.status).toBe('DELIVERY_PENDING')
    expect(resumed.receipt.sourceTxId).toBe(pending.receipt.sourceTxId)
    expect(resumedExecutor.sent).toHaveLength(0)
  })

  it('confirms a submitted dispatch through the read-only status action', async () => {
    const transferPlan = prepare(DEFAULT_BRIDGE_REGISTRY, {
      source: { chain: 'ethereum', asset: 'eth' },
      destination: { chain: 'aleo', asset: 'eth' },
      amount: '0.0000000000000001',
      recipient: 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n',
      sender: ACCOUNT,
    })
    const recipientBytes32 = '0xb102e0d37e02ec5dbba2460287ac07ef7ea8ee636392ce235402308299901811'
    const pendingExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n, receipt: 'pending' })
    const pending = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, pendingExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32,
      confirmationTimeoutMs: 0,
    })
    const confirmingExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n })

    const receipt = await getStatus(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: confirmingExecutor.bridgeExecutor },
      globalThis.fetch,
      { plan: transferPlan, receipt: pending.receipt },
    )

    expect(receipt.status).toBe('DELIVERY_PENDING')
    expect(confirmingExecutor.sent).toHaveLength(0)
  })

  it('recovers a submitted dispatch from a compact checkpoint', async () => {
    const transferPlan = prepare(DEFAULT_BRIDGE_REGISTRY, {
      source: { chain: 'ethereum', asset: 'eth' },
      destination: { chain: 'aleo', asset: 'eth' },
      amount: '0.0000000000000001',
      recipient: 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n',
      sender: ACCOUNT,
    })
    const recipientBytes32 = '0xb102e0d37e02ec5dbba2460287ac07ef7ea8ee636392ce235402308299901811'
    const pendingExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n, receipt: 'pending' })
    const pending = await executeEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, pendingExecutor.bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32,
      confirmationTimeoutMs: 0,
    })
    const checkpoint = createBridgeCheckpoint(transferPlan, pending.receipt)
    const confirmingExecutor = executor({ amount: 100n, nativeValue: 69_000_000_000_101n })

    const progress = await recover(
      DEFAULT_BRIDGE_REGISTRY,
      { ethereum: { family: 'evm', publicClient: confirmingExecutor.bridgeExecutor.publicClient } },
      globalThis.fetch,
      { checkpoint },
    )

    expect(progress.next).toBe('wait')
    expect(progress.receipt.status).toBe('DELIVERY_PENDING')
    expect(confirmingExecutor.sent).toHaveLength(0)
  })

  it('rejects a wallet connected to the wrong chain', async () => {
    const transferPlan = plan('hyperlane:ethereum/eth->aleo/eth', '1')
    const { bridgeExecutor } = executor({ amount: 1_000_000_000_000_000_000n, nativeValue: 1_000_000_000_000_000_001n, chainId: 11155111 })
    await expect(quoteEvmHyperlaneTransfer(DEFAULT_BRIDGE_REGISTRY, bridgeExecutor, {
      plan: transferPlan,
      recipientBytes32: RECIPIENT,
    })).rejects.toThrow(/expected 1/)
  })
})


describe('private EVM Hyperlane wire and recovery', () => {
  it('reuses the commitment verbatim through quote, dispatch, checkpoint, and recovery', async () => {
    const registry = withPrivateMint(DEFAULT_BRIDGE_REGISTRY, 'hyperlane:ethereum/eth->aleo/eth')
    const { bridgeExecutor, sent } = executor({ amount: 100n, nativeValue: 101n })
    const clients = {
      ethereum: bridgeExecutor,
      aleo: { family: 'aleo' as const, publicClient: { request: async () => null } as never },
    }
    const quoted = await quote(registry, clients, {
      source: { chain: 'ethereum', asset: 'eth' }, destination: { chain: 'aleo', asset: 'eth' },
      amount: '0.0000000000000001', recipient: ALEO_RECIPIENT,
      hyperlane: { addressEncoding: { commitmentHex: COMMITMENT_HEX } },
    })
    expect(quoted.kind).toBe('evm-hyperlane')
    if (quoted.kind !== 'evm-hyperlane') throw new Error('Expected EVM Hyperlane')
    expect(quoted.recipientBytes32).toBe(`0x${COMMITMENT_HEX}`)
    expect(quoted.plan.steps).toContainEqual(expect.objectContaining({ key: 'destination-claim', executor: 'aleo-wallet' }))
    const execution = await execute(registry, clients, { plan: quoted.plan, skipRouteStatus: true })
    const decoded = decodeFunctionData({ abi: ABI, data: sent[0]!.data })
    expect(decoded.args).toEqual([1634493807, `0x${COMMITMENT_HEX}`, 100n])
    const checkpoint = createBridgeCheckpoint(quoted.plan, execution.receipt)
    expect(checkpoint.intent.hyperlane).toEqual(quoted.plan.hyperlane)
    const progress = await recover(registry, { ethereum: bridgeExecutor,
      aleo: { family: 'aleo', publicClient: { request: async () => null } as never },
    }, fetch, { checkpoint })
    expect(progress.plan.hyperlane).toEqual(quoted.plan.hyperlane)
    expect(progress.receipt.protocolState.recipientBytes32).toBe(`0x${COMMITMENT_HEX}`)
    expect(sent).toHaveLength(1)
  })

  it('rejects a private low-level recipient override before any RPC or signature', async () => {
    const registry = withPrivateMint(DEFAULT_BRIDGE_REGISTRY, 'hyperlane:ethereum/eth->aleo/eth')
    const privatePlan = prepare(registry, {
      source: { chain: 'ethereum', asset: 'eth' }, destination: { chain: 'aleo', asset: 'eth' },
      amount: '1', recipient: ALEO_RECIPIENT,
      hyperlane: { addressEncoding: { commitmentHex: COMMITMENT_HEX } },
    })
    const { bridgeExecutor, sent } = executor({ amount: 1n, nativeValue: 2n })
    const chain = vi.spyOn(bridgeExecutor.publicClient, 'getChainId')
    await expect(executeEvmHyperlaneTransfer(registry, bridgeExecutor, { plan: privatePlan, recipientBytes32: RECIPIENT })).rejects.toThrow(/do not match/)
    expect(sent).toHaveLength(0)
    expect(chain).not.toHaveBeenCalled()
  })
})


it('resumes a private token approval with the same commitment and no duplicate approval', async () => {
  const registry = withPrivateMint(DEFAULT_BRIDGE_REGISTRY, 'hyperlane:ethereum/wbtc->aleo/wbtc')
  const options: Parameters<typeof executor>[0] = { token: WBTC, amount: 100_000n, nativeValue: 50_000n, receipt: 'pending' }
  const { bridgeExecutor, sent } = executor(options)
  const privatePlan = prepare(registry, {
    source: { chain: 'ethereum', asset: 'wbtc' }, destination: { chain: 'aleo', asset: 'wbtc' },
    amount: '0.001', recipient: ALEO_RECIPIENT,
    hyperlane: { addressEncoding: { commitmentHex: COMMITMENT_HEX } },
  })
  const execution = await execute(registry, {
    ethereum: bridgeExecutor,
    aleo: { family: 'aleo', publicClient: { request: async () => null } as never },
  }, { plan: privatePlan, skipRouteStatus: true, confirmationTimeoutMs: 0 })
  expect(execution.receipt.status).toBe('SOURCE_APPROVAL_PENDING')
  options.receipt = 'confirmed'
  options.allowance = 100_000n
  const progress = await recover(registry, { ethereum: bridgeExecutor }, fetch, { checkpoint: createBridgeCheckpoint(privatePlan, execution.receipt) })
  expect(progress.next).toBe('resume')
  if (progress.next !== 'resume') throw new Error('Expected resume')
  await resume(registry, { ethereum: bridgeExecutor }, { progress, skipRouteStatus: true })
  expect(sent).toHaveLength(2)
  const dispatch = decodeFunctionData({ abi: ABI, data: sent[1]!.data })
  expect(dispatch.functionName).toBe('transferRemote')
  expect(dispatch.args?.[1]).toBe(`0x${COMMITMENT_HEX}`)
})
