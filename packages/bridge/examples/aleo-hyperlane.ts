import { aleoExampleOptions, type ExampleOptions } from './options.js'
import {
  createAleoClient,
  createBridgeClient,
  createEvmClient,
  createSolanaClient,
  DEFAULT_SOLANA_RPC_URL,
  evmHttp,
  parseDecimalAmount,
  solanaHttp,
} from '@provablehq/aleo-bridge-sdk'

const EXECUTION_ACKNOWLEDGEMENT = 'I_UNDERSTAND_THIS_MOVES_REAL_FUNDS'
const EXECUTION_ENVIRONMENT_VARIABLE = 'EXECUTE_BRIDGE'
const ALEO_CONFIRMATION_TIMEOUT_MS = 5 * 60_000

type AleoHyperlaneAsset = 'ETH' | 'SOL' | 'WBTC' | 'USDT'
type AssetConfiguration = {
  source: { chain: string, asset: string }
  destination: { chain: string, asset: string }
  balanceProgram: string
  amount: string
  recipientEnvironmentVariable: string
}

const ASSETS: Record<AleoHyperlaneAsset, AssetConfiguration> = {
  ETH: {
    source: { chain: 'aleo', asset: 'eth' },
    destination: { chain: 'ethereum', asset: 'eth' },
    balanceProgram: 'arc20_eth.aleo',
    amount: '0.000000000000000001',
    recipientEnvironmentVariable: 'ETHEREUM_RECIPIENT',
  },
  SOL: {
    source: { chain: 'aleo', asset: 'sol' },
    destination: { chain: 'solana', asset: 'sol' },
    balanceProgram: 'arc20_sol.aleo',
    amount: '0.000000001',
    recipientEnvironmentVariable: 'SOLANA_RECIPIENT',
  },
  WBTC: {
    source: { chain: 'aleo', asset: 'wbtc' },
    destination: { chain: 'ethereum', asset: 'wbtc' },
    balanceProgram: 'arc20_wbtc.aleo',
    amount: '0.00000001',
    recipientEnvironmentVariable: 'ETHEREUM_RECIPIENT',
  },
  USDT: {
    source: { chain: 'aleo', asset: 'usdt' },
    destination: { chain: 'ethereum', asset: 'usdt' },
    balanceProgram: 'shield_arc22_usdt.aleo',
    amount: '3',
    recipientEnvironmentVariable: 'ETHEREUM_RECIPIENT',
  },
}

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required`)
  return value
}

function parseUnsignedLiteral(value: string | null, width: 'u128'): bigint {
  if (value == null) return 0n
  const match = new RegExp(`^(0|[1-9][0-9]*)${width}$`).exec(value.trim())
  if (!match) throw new Error(`Expected an Aleo ${width} literal, received ${value}`)
  return BigInt(match[1]!)
}

function formatAmount(value: bigint, decimals: number): string {
  const unit = 10n ** BigInt(decimals)
  const whole = value / unit
  const fraction = (value % unit).toString().padStart(decimals, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

/**
 * Moves a public wrapped asset from Aleo back to Ethereum or Solana through Hyperlane.
 *
 * The default run reads the source balance and current relayer payment, prints
 * them, and exits without requesting a signature. With execution enabled, the
 * Aleo wallet burns the public wrapped balance and dispatches a cross-chain
 * message; Hyperlane then releases the corresponding asset on the destination.
 *
 * @param asset ETH, SOL, WBTC, or USDT representation to burn on Aleo and release on its origin chain.
 * @param options Overrides the amount and execution gate; defaults to the example amount and environment acknowledgement.
 * @returns After read-only inspection or verified destination delivery,
 * depending on the execution acknowledgement.
 * @throws Error When configuration is missing, the source balance or fee
 * balance is insufficient, the source transaction fails, or delivery cannot be verified.
 *
 * @example
 * await runAleoHyperlaneExample('ETH')
 */
export async function runAleoHyperlaneExample(asset: AleoHyperlaneAsset, options: ExampleOptions = {}): Promise<void> {
  const config = ASSETS[asset]
  const recipient = requiredEnvironmentVariable(config.recipientEnvironmentVariable)
  const privateKey = requiredEnvironmentVariable('ALEO_PRIVATE_KEY')
  const networkUrl = process.env.ALEO_RPC_URL?.trim() || 'https://edge.provable.com/api/v2'

  // This route spends a public Aleo token balance. If the amount is held in a
  // private record, unshield it and wait for that transaction to be accepted
  // before running this example. Hyperlane cannot spend the record directly.

  // ── Connect the source account and networks ──────────────────────────
  // The public Aleo client reads visible token balances and transaction status.
  // The wallet client holds the source authority, delegates proof construction,
  // signs the completed proof, and broadcasts it. FeeMaster is disabled, so the
  // same Aleo account pays the transaction fee from its public credits balance.
  const { loadNetwork } = await import('@provablehq/veil-aleo-sdk')
  const aleo = await loadNetwork('mainnet')
  const { publicClient, walletClient: nativeWalletClient, account } = aleo.createAleoClient({
    privateKey,
    networkUrl,
    ...aleoExampleOptions(),
    useFeeMaster: false,
    confirmationTimeout: ALEO_CONFIRMATION_TIMEOUT_MS,
  })

  // A destination client is unnecessary for the read-only source inspection.
  // Execution adds one so settlement can compare the recipient's destination
  // balance with the value recorded immediately before source submission.
  const executionEnabled = options.execute ?? (process.env[EXECUTION_ENVIRONMENT_VARIABLE] === EXECUTION_ACKNOWLEDGEMENT)
  const destinationClient = executionEnabled
    ? config.destination.chain === 'ethereum'
      ? createEvmClient({ transport: evmHttp(requiredEnvironmentVariable('ETHEREUM_RPC_URL')) })
      : createSolanaClient({
          transport: solanaHttp(process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC_URL),
        })
    : undefined

  const bridge = createBridgeClient({
    environment: 'mainnet',
    clients: {
      aleo: createAleoClient({ publicClient, account: nativeWalletClient }),
      ...(destinationClient ? { [config.destination.chain]: destinationClient } : {}),
    },
  })

  // ── Price the intended transfer ─────────────────────────────────────
  // The caller supplies familiar chain and asset names, an amount, and the
  // destination account. The bridge catalog supplies the deployed programs,
  // remote domain, decimal widths, and required stages for that direction.
  // Quote reads the current Hyperlane delivery payment and returns the plan
  // execution must use. It does not request a signature or move the wrapped
  // asset. ETH, SOL, and WBTC use one atomic unit. USDT uses 3.
  const quoteParams = {
    source: config.source,
    destination: config.destination,
    bridgeProtocol: 'hyperlane' as const,
    amount: options.amount ?? config.amount,
    recipient,
    sender: String(account.address),
  }

  // ── Check funds and the current delivery payment ────────────────────
  // Hyperlane's interchain gas paymaster charges for relaying and executing the
  // message on the destination. That payment is separate from the Aleo fee for
  // proving and submitting the source transaction. These three concurrent
  // reads do not request a signature or move the wrapped asset.
  const [assetLiteral, publicCredits, gasQuote] = await Promise.all([
    publicClient.readContract({ programId: config.balanceProgram, mapping: 'balances', key: account.address }),
    publicClient.getBalance({ address: account.address }),
    bridge.quote(quoteParams),
  ])
  if (gasQuote.kind !== 'aleo-hyperlane') throw new Error(`Unexpected quote kind: ${gasQuote.kind}`)
  const plan = gasQuote.plan
  const amountAtomic = parseDecimalAmount(plan.amountIn, plan.sourceAsset.decimals)
  const assetBalance = parseUnsignedLiteral(assetLiteral, 'u128')

  console.log(`Read-only Aleo ${asset} to ${config.destination.chain} ${asset} preflight`)
  console.table({
    route: plan.route.id,
    sender: account.address,
    recipient,
    amount: `${formatAmount(amountAtomic, plan.sourceAsset.decimals)} ${asset}`,
    [`${asset.toLowerCase()}PublicBalance`]: `${formatAmount(assetBalance, plan.sourceAsset.decimals)} ${asset}`,
    publicCreditsBalance: `${formatAmount(publicCredits, 6)} credits`,
    hyperlaneHookPayment: `${formatAmount(gasQuote.paymentMicrocredits, 6)} credits`,
    sourceOperation: 'selected by plan.route',
    sourceBalanceType: 'public',
    recordScanner: 'not used',
  })

  // ── Stop before the fund-moving boundary by default ─────────────────
  // A normal run ends after printing the route, balances, and relayer payment.
  // The exact acknowledgement makes mainnet submission an explicit operator
  // decision rather than a side effect of copying or inspecting the tutorial.
  if (!executionEnabled) {
    console.log(`\nPreflight complete; no ${asset} was burned.`)
    console.log(`Set ${EXECUTION_ENVIRONMENT_VARIABLE}=${EXECUTION_ACKNOWLEDGEMENT} to submit the transfer.`)
    return
  }
  if (assetBalance < amountAtomic) throw new Error(`Insufficient public Aleo ${asset} balance`)

  // The Aleo hook requires the submitted relayer payment to equal its current
  // on-chain calculation. Read it again immediately before proving; an oracle
  // update between the earlier display and submission would otherwise reject
  // the transaction while still risking its Aleo fee. This route spends only a
  // public ARC-20 balance. The earlier unshield transaction, when needed, is
  // separate from this bridge transfer and is never repeated by execute().
  const latestQuote = await bridge.quote(quoteParams)
  if (latestQuote.kind !== 'aleo-hyperlane') throw new Error(`Unexpected quote kind: ${latestQuote.kind}`)
  if (publicCredits < latestQuote.paymentMicrocredits) {
    throw new Error(`Insufficient public credits for the Hyperlane hook payment of ${latestQuote.paymentMicrocredits} microcredits`)
  }
  if (latestQuote.paymentMicrocredits !== gasQuote.paymentMicrocredits) {
    console.log(`Hyperlane hook quote changed from ${gasQuote.paymentMicrocredits} to ${latestQuote.paymentMicrocredits} microcredits; using the latest quote.`)
  }
  const result = await bridge.execute({
    plan,
    mode: 'signer',
    privateFee: false,
    gasPaymentMicrocredits: latestQuote.paymentMicrocredits,
    onCheckpoint(checkpoint) {
      // The callback can run after proof construction and again after broadcast.
      // A durable application replaces its saved checkpoint each time; this
      // tutorial prints it and does not manage storage.
      console.log('Optional recovery checkpoint:', JSON.stringify(checkpoint))
    },
  })
  if (result.kind !== 'aleo-hyperlane') throw new Error(`Unexpected execution kind: ${result.kind}`)

  // ── Observe settlement without authorizing another transaction ──────
  // Source acceptance is irreversible: the wrapped asset has been burned and
  // must not be submitted again. Settlement reads chain state until the
  // destination balance has increased by the expected amount. A timeout or RPC
  // error does not undo the source burn; inspect the printed transaction id and
  // recover from the latest checkpoint instead of starting a second transfer.
  const progress = await bridge.wait({ progress: { next: 'wait', plan, receipt: result.receipt } })
  if (progress.next === 'failed') throw new Error(progress.error)
  if (progress.next !== 'done') throw new Error(`Unexpected next operation: ${progress.next}`)
  console.log(`\nAleo ${asset} bridge completed:`, progress.receipt)
}
