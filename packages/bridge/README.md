# @provablehq/aleo-bridge-sdk

[All Veil packages](../../README.md#packages) · [Documentation](https://provablehq.github.io/veil/packages/bridge) · [npm](https://www.npmjs.com/package/@provablehq/aleo-bridge-sdk) · [LLM index](../../llms.txt)

Moves assets through reviewed Hyperlane, Circle xReserve, Circle CCTP, and Verulink deployments.
Verulink moves public ALEO between Aleo and BNB Smart Chain (BSC).
CCTP moves native USDC between Arc and Ethereum, Base, or Arbitrum; xReserve brings
Arc USDC to Aleo as USDCx and redeems Aleo USDCx back to Arc USDC.

The package supports browser wallets, local keys, and Privy or Dynamic server wallets. It does not choose a
wallet, store transfer progress, or submit a second transaction after an
interruption without caller authorization.

The package versions in lockstep with the `@provablehq/veil-*` packages.
Deprecated options stay supported until the next major release.

## Upgrading existing bridge integrations

Existing method signatures remain supported. Plans and checkpoints saved with
registries `2026-08-31.solana-deposits.1`, `2026-09-30.hyperlane-bat-usdg-zec.1`, and
`2026-11-04.verulink-bsc.1` work with this release when the route,
assets, and protocol-specific chain details match the reviewed previous
snapshot. The `2026-12-07.hyperlane-owner-metadata.1` snapshot is also supported
for unchanged routes. Recovery validates that match before reading a network or signing.
It does not repeat a submitted source transaction. Unknown versions or changed
deployments still require an explicit migration; do not rewrite a checkpoint's
registry version to bypass validation.

**TypeScript consumers with exhaustive switches or complete lookup tables must
handle the new variants when upgrading to this minor release:**

| Public type | Additional value |
| --- | --- |
| `BridgeProtocol` | `cctp`, `verulink` |
| `BridgeQuoteKind`, `BridgeQuote`, `BridgeExecutionKind`, `BridgeExecution` | `evm-cctp`, `aleo-verulink`, `evm-verulink` discriminators |
| `BridgeNextAction.kind` | `cctp-mint`, `verulink-claim` |
| `aleo-xreserve` quote `status` | `quoted` for routes with live fee estimates; fixed-fee routes retain `not-queried` |

For example, extend a protocol label map rather than casting away the new type:

```ts
import type { BridgeProtocol } from '@provablehq/aleo-bridge-sdk'

const protocolLabels = {
  xreserve: 'Circle xReserve',
  hyperlane: 'Hyperlane',
  cctp: 'Circle CCTP',
  verulink: 'Verulink',
} satisfies Record<BridgeProtocol, string>
```

Add `evm-cctp`, `aleo-verulink`, and `evm-verulink` cases when branching on quotes or executions. Route discovery
now includes additional chains and routes; filter by protocol or endpoints if
an application only supports the existing integrations. Filtering limits
runtime discovery but does not narrow the exported TypeScript unions.

## Private Hyperlane delivery

Opt into commitment-based EVM/Solana-to-Aleo delivery with
`hyperlane: { addressEncoding: { commitmentHex } }` on a reviewed private route.
The encoding stays fixed through quoting, execution, and recovery. After
the warp route's `claimable` mapping shows funds, `complete` submits the recipient-authorized Aleo claim.
Recovery and bounded counter scans use that mapping without Circle API calls or
a source transaction/message id.
`DEFAULT_BRIDGE_REGISTRY` enables private inbound claim and private outbound
transfer metadata for all 17 active mainnet non-ALEO Hyperlane pairs (34
directional routes) while keeping native ALEO routes public-only. Veil does not
bundle a default USDT BSC pair (unlike Shield's 18-pair catalog); custom or
testnet deployments must supply reviewed metadata in an injected registry.
See [private Hyperlane setup and recovery](docs/hyperlane-private-mint.md)
and the [example](examples/private-hyperlane.ts).

Private outbound fee accounting is available separately through
`hyperlane.aleo.quotePrivateTransfer`, which reads the reviewed Aleo fee mapping,
deducts the included token fee from the gross amount, and sums both private
dispatch hook payments. Opt into the separate eleven-input execution path with
`bridge.execute({ plan, hyperlanePrivateTransfer: { quote } })` or
`hyperlane.aleo.executePrivateTransfer`. Private execution requires explicitly
reviewed token, proof, mailbox, and pause metadata; existing public transitions
retain their interfaces. See [private outbound fees](docs/hyperlane-private-mint.md#account-for-private-outbound-transfer-fees).

## Supported transfers

| Source | Destination | Asset received | Provider |
| --- | --- | --- | --- |
| Aleo public ALEO | BSC | Wrapped ALEO | Verulink |
| BSC wrapped ALEO | Aleo | Public ALEO | Verulink |
| Ethereum ETH | Aleo | ETH | Hyperlane |
| Aleo ETH | Ethereum | ETH | Hyperlane |
| Ethereum WBTC | Aleo | WBTC | Hyperlane |
| Aleo WBTC | Ethereum | WBTC | Hyperlane |
| Ethereum USDT | Aleo | USDT | Hyperlane |
| Aleo USDT | Ethereum | USDT | Hyperlane |
| Ethereum BAT | Aleo | BAT | Hyperlane |
| Aleo BAT | Ethereum | BAT | Hyperlane |
| Ethereum USDG | Aleo | USDG | Hyperlane |
| Aleo USDG | Ethereum | USDG | Hyperlane |
| Solana SOL | Aleo | SOL | Hyperlane |
| Aleo SOL | Solana | SOL | Hyperlane |
| Solana BAT, USDG, or ZEC | Aleo | BAT, USDG, or ZEC | Hyperlane |
| Aleo BAT, USDG, or ZEC | Solana | BAT, USDG, or ZEC | Hyperlane |
| Solana jitoSOL | Aleo | jitoSOL | Hyperlane |
| Aleo jitoSOL | Solana | jitoSOL | Hyperlane |
| Solana NVDAx | Aleo | NVDAx | Hyperlane |
| Aleo NVDAx | Solana | NVDAx | Hyperlane |
| HyperEVM HYPE | Aleo | HYPE | Hyperlane |
| Aleo HYPE | HyperEVM | HYPE | Hyperlane |
| Ethereum or Solana PAXG | Aleo | PAXG | Hyperlane |
| Aleo PAXG | Ethereum or Solana | PAXG | Hyperlane |
| Solana TSLAx, SPYx, or QQQx | Aleo | TSLAx, SPYx, or QQQx | Hyperlane |
| Aleo TSLAx, SPYx, or QQQx | Solana | TSLAx, SPYx, or QQQx | Hyperlane |
| Ethereum USDC | Aleo | USDCx | Circle xReserve |
| Arc USDC | Aleo | USDCx | Circle xReserve |
| Ethereum, Base, or Arbitrum USDC | Arc | USDC | Circle CCTP V2 |
| Arc USDC | Ethereum, Base, or Arbitrum | USDC | Circle CCTP V2 |
| Aleo USDCx | Ethereum or Arc | USDC | Circle xReserve |

The registry also contains incomplete ALEO and USAD Hyperlane entries for
deployment discovery. Those entries are marked `metadata-required` and cannot
be quoted or executed.

BAT, USDG, and ZEC use SPL-collateral warp routes on Solana. BAT and ZEC use
the classic SPL Token program; USDG uses Token-2022. The SDK can build and
submit both Solana-to-Aleo and Aleo-to-Solana transfers and tracks delivery by
the recipient's associated token account.

jitoSOL is registered as active in both directions with 9 decimals on each
chain, classic SPL collateral on Solana, and `shield_arc22_jitosol.aleo` on
Aleo. Registry availability identifies a complete SDK deployment; on-chain
pauses still control whether mints and burns can proceed. Existing pause checks
apply to both directions. See the [deployment snapshot](./docs/jitosol.md) for
pinned accounts and the [ARC-22 example](./examples/README.md#bat-usdg-zec-jitosol-and-nvdax-live-quotes-transfers-and-recovery).

NVDAx is active in both directions with 8 decimals on each chain, Token-2022
collateral on Solana, and `shield_arc22_nvdax.aleo` on Aleo. Transfers use public
Aleo balances; shield/unshield uses the shared `shield_arc22_freezelist.aleo`.
Existing amount parameters use raw mint units. For explicit xStock shares, configure `createBridgeClient({ xstock: { baseUrl, store } })` and pass shares as the quote amount: `bridge.quote({ source, destination, recipient, amount: { shares: '1' } })`. It applies the multiplier once and returns the usual quote, whose raw plan records the share input as `xstockShares`; `execute` re-checks that multiplier before signing and throws `XstockMultiplierChangedError` if it changed. See [share conversion](../dex-utils/README.md#xstock).
See the [NVDAx deployment snapshot](./docs/nvdax.md) for reviewed accounts,
mint extensions, gas configuration, and runnable quote commands.

HYPE, PAXG, TSLAx, SPYx, and QQQx have complete SDK metadata for both directions.
HYPE connects HyperEVM to Aleo; PAXG connects Ethereum/Solana to Aleo; the
three xStocks connect Solana to Aleo. PAXG uses 18 decimals on Aleo/Ethereum
and 6 on Solana. Each route's Aleo owner is its `hyp_admin_warp_<asset>_v2.aleo`
admin program, matching the published on-chain metadata.
See the [deployment and activation notes](./docs/set-b.md).

`SolanaHyperlaneRouteMetadata` retains its native SOL fields, including the
required `nativeCollateralPda`. SPL integrations use `SolanaHyperlaneSplRouteMetadata`;
code that accepts both kinds uses `SolanaHyperlaneTransferMetadata` and narrows
on `routerType === 'spl-collateral'`. `BuildTransferRemoteParameters` defaults to
native metadata; its optional type parameter accepts either new metadata type.
Existing native callers do not need a discriminator or other changes.

## Redeem Aleo USDCx on Arc

Use the existing private or public burn flow with `destination: { chain: 'arc',
asset: 'usdc' }`. The SDK targets xReserve domain `26` and enforces the deployed
2-USDCx minimum. Arc quotes read the live withdrawal-fee endpoint and execution
rechecks fee coverage before asking the Aleo wallet to prove and submit.
The burn transition has no on-chain fee cap; quoted delivery is an estimate.
The recipient receives USDC without signing or funding gas on Arc.

```ts
const quote = await bridge.quote({
  source: { chain: 'aleo', asset: 'usdcx' },
  destination: { chain: 'arc', asset: 'usdc' },
  amount: '2',
  recipient: arcAddress,
})
await bridge.execute({ plan: quote.plan, userRecord, onCheckpoint })
```

Persist checkpoints before submission and use `recover`/`resume` after an
interruption. Outbound xReserve status tracks source acceptance; destination
confirmation still requires an Arc receipt or balance check. Do not repeat a
burn because provider delivery is pending.

The opt-in `aleo-arc` mainnet test checks an accepted private burn, the Arc USDC
transfer event, and the recipient balance increase. One live run delivered
1.9836 USDC from a 2-USDCx burn in approximately 46 seconds including proving;
this measurement is not a delivery guarantee.

## Send Arc USDC to Ethereum, Base, or Arbitrum

Connect an Arc EVM wallet and a public client for the destination. Select
`ethereum` for Ethereum mainnet, `base`, or `arbitrum`:

```ts
const quote = await bridge.quote({
  source: { chain: 'arc', asset: 'usdc' },
  destination: { chain: 'base', asset: 'usdc' },
  amount: '5',
  sender: arcAddress,
  recipient: destinationAddress,
  cctp: { speed: 'standard', forwarding: true },
})
const execution = await bridge.execute({ plan: quote.plan, onCheckpoint })
const progress = await bridge.wait({
  progress: { next: 'wait', plan: quote.plan, receipt: execution.receipt },
})
```

The quote includes the current destination forwarding cost and carries an
approved fee ceiling into execution and checkpoint recovery. With forwarding,
the displayed receive amount deducts that full ceiling: excess forwarding gas
budget may be spent as a priority fee and is not promised as a refund. Forwarding pays
for destination submission; the recipient needs no destination gas or signature.
With `forwarding: false`, `complete` requires a destination wallet and its native
gas. Arc requires USDC for the burn plus source gas in either mode.
These routes transfer native USDC, including USDC received from an Aleo → Arc
withdrawal. ETH and bridged USDC variants such as USDC.e are not supported.

## Bring USDC to Arc

Configure EVM clients for the source chain and Arc, then use the same bridge
lifecycle as other routes:

```ts
const quote = await bridge.quote({
  source: { chain: 'ethereum', asset: 'usdc' }, // also 'base' or 'arbitrum'
  destination: { chain: 'arc', asset: 'usdc' },
  bridgeProtocol: 'cctp',
  amount: '5',
  sender: evmAddress,
  recipient: evmAddress,
  cctp: { speed: 'fast', forwarding: true, maxFee: '0.25' },
})
const execution = await bridge.execute({
  plan: quote.plan,
  onCheckpoint: saveCheckpoint,
})
const progress = await bridge.wait({
  progress: { next: 'wait', plan: quote.plan, receipt: execution.receipt },
})
```

`speed` defaults to `standard`. `forwarding` defaults to `true`: Circle submits
the destination mint and deducts its quoted fee, so the recipient need not
already hold Arc gas. With forwarding disabled, `complete` requires an Arc
signer with gas. `maxFee` is a decimal USDC ceiling; when omitted, the quote
pins the current fee. Execute the returned `quote.plan` to retain that ceiling.
A higher live fee requires a new quote. Source-chain gas is separate.

These routes accept native USDC only. They do not swap ETH or bridge arbitrary
ERC-20 tokens. After verified Arc delivery, a separate xReserve transfer can
move Arc USDC to Aleo USDCx. Persist each leg's checkpoint independently and
recover it before retrying; never repeat a submitted burn after a timeout.

If forwarding stalls after attestation, an application can call
`bridge.complete({ progress, circle: { manualMint: true }, onCheckpoint })`
with a funded Arc signer. The SDK verifies the original burn and checks that
its nonce is unused; the original recipient and forwarding hook remain fixed.
This never repeats the source burn. Normal `wait` polling does not trigger
manual minting automatically.

Consumers with exhaustive switches MUST handle the new `cctp` protocol and
`evm-cctp` quote/execution variants.

## Create a browser client

A browser application supplies public network access and the wallet accounts
that may authorize transfers. Public clients read balances, fees, and
transaction status. Wallet clients request signatures only when a fund-moving
action runs.

```ts
import {
  createAleoClient,
  createBridgeClient,
  createEvmClient,
  createSolanaClient,
  evmHttp,
  evmProvider,
  solanaHttp,
  solanaWallet,
} from '@provablehq/aleo-bridge-sdk'

const bridge = createBridgeClient({
  environment: 'mainnet',
  clients: {
    ethereum: createEvmClient({
      transport: evmHttp(ethereumRpcUrl),
      account: evmProvider(window.ethereum),
    }),
    solana: createSolanaClient({
      transport: solanaHttp(solanaRpcUrl),
      account: solanaWallet({
        wallet,
        account: wallet.accounts[0],
        chain: 'solana:mainnet',
      }),
    }),
    aleo: createAleoClient({
      publicClient: aleoPublicClient,
      account: aleoWalletClient,
    }),
  },
})
```

An EIP-1193 provider, such as `window.ethereum`, can supply both EVM reads and
wallet requests when `transport` is omitted. A separate transport keeps public
reads independent from the wallet provider. Solana always requires a public
transport because Wallet Standard accounts authorize transactions but do not
provide general RPC access.

An existing viem wallet client can be passed as
`createEvmClient({ walletClient })`. Add `publicClient` when reads and receipt
polling should use a different viem client.

## Create a local-key client

A bot or server can use local EVM and Solana keys through the supplied account
adapters. An Aleo local account comes from `@provablehq/veil-aleo-sdk`, which
supports delegated or local proving.

```ts
import {
  createAleoClient,
  createBridgeClient,
  createEvmClient,
  createSolanaClient,
  evmHttp,
  evmPrivateKey,
  solanaHttp,
  solanaKeyPair,
} from '@provablehq/aleo-bridge-sdk'
import { loadNetwork } from '@provablehq/veil-aleo-sdk'

const aleoNetwork = await loadNetwork('mainnet')
const {
  publicClient: aleoPublicClient,
  walletClient: aleoWalletClient,
} = aleoNetwork.createAleoClient({
    privateKey: aleoPrivateKey,
    provingMode: 'delegated',
  })

const bridge = createBridgeClient({
  environment: 'mainnet',
  clients: {
    ethereum: createEvmClient({
      transport: evmHttp(ethereumRpcUrl),
      account: evmPrivateKey(evmPrivateKey),
    }),
    solana: createSolanaClient({
      transport: solanaHttp(solanaRpcUrl),
      account: solanaKeyPair(solanaSecretKeyBytes),
    }),
    aleo: createAleoClient({
      publicClient: aleoPublicClient,
      account: aleoWalletClient,
    }),
  },
})
```

Local EVM and Solana accounts sign inside the caller's process and broadcast
through their configured transports. The bridge client never receives the raw
key after the account adapter is created.

## Create a server-wallet client

Bots and backend services can sign through Privy or Dynamic using optional
provider entry points. The helpers return the same chain clients used by the
bridge lifecycle, with public RPC access supplied independently.

| Import | Helpers |
| --- | --- |
| `@provablehq/aleo-bridge-sdk/privy` | `createPrivyEvmClient`, `createPrivySolanaClient` |
| `@provablehq/aleo-bridge-sdk/dynamic` | `createDynamicEvmClient`, `createDynamicSolanaClient` |

```ts
import { createPrivyEvmClient } from '@provablehq/aleo-bridge-sdk/privy'

const ethereum = await createPrivyEvmClient({
  client: privy,
  walletId: evmWallet.id,
  address: evmWallet.address,
  transport: evmHttp(ethereumRpcUrl),
})
```

The caller supplies an authenticated provider client and an existing wallet.
Construction does not sign or submit. EVM uses the provider's viem signer;
Solana retains the bridge's existing signatures and validates the remote
signature before broadcasting through the caller's RPC.

The [server-wallet guide](./examples/remote-wallets/README.md) covers provider
setup, optional dependencies and tested versions, wallet metadata, authorization,
and runnable configuration examples for both chains and providers.

## Find supported assets and routes

The registry is the reviewed catalog bundled with the package. Reading it does
not contact a network or request a wallet signature.

```ts
const assets = bridge.registry.getAssets({
  environment: bridge.environment,
  chainId: 'aleo',
})

const routes = bridge.registry.getRoutes({
  environment: bridge.environment,
  sourceChainId: 'ethereum',
  destinationChainId: 'aleo',
})
```

Applications select assets by chain and asset names. They do not construct
encoded route strings or copy contract addresses into transfer requests.
`getRoutes` can also return `metadata-required` entries; check `availability`
before presenting a route as executable.

`availability` is a static review flag. Whether a route is actually open right
now is decided on chain: each Aleo program in a route keeps a pause mapping that
its `finalize` asserts is false, the xReserve contract and CCTP
MessageTransmitter expose `paused()`, and the Ethereum Hyperlane Mailbox runs a
pausable hook on every dispatch to Aleo and a pausable ISM on every delivery
from it. The registry records where each of those flags lives, and
`getRouteStatus` reads them through the configured public clients.

```ts
const status = await bridge.getRouteStatus({ routeId: 'hyperlane:aleo/eth->ethereum/eth' })

if (status.paused) {
  for (const source of status.sources) {
    if (source.state === 'paused') console.log(source)
  }
}
```

Each entry in `sources` reports `active`, `paused`, `unknown` (the read failed),
or `skipped` (no client is configured for that chain). `paused` is true only
when a flag actually read as paused. The same reads run inside `quote`, whose
result carries `paused` and `routeStatus`, and inside `execute`, `resume`, and
`complete`, which refuse a paused route before any wallet interaction.

## Move an asset across chains

Every transfer follows the same caller lifecycle:

1. `quote` checks that the requested transfer is supported and reports current
   costs that can be known before submission.
2. `execute` asks the source wallet to authorize the required source-chain
   transactions.
3. `wait` follows the submitted transfer until it finishes, fails, or requires
   another wallet authorization.
4. `resume` or `complete` runs only when `progress.next` requests that action.

### 1. Quote the transfer

The caller supplies the source asset, destination asset, amount, recipient, and
optional provider. The result reports route-specific fees, balance or approval
requirements where available, and the plan that must be passed to execution.
Quoting can read networks and providers, but it does not request a signature or
move funds.

```ts
const quote = await bridge.quote({
  source: { chain: 'ethereum', asset: 'wbtc' },
  destination: { chain: 'aleo', asset: 'wbtc' },
  bridgeProtocol: 'hyperlane',
  amount: '0.001',
  sender: ethereumAddress,
  recipient: aleoAddress,
})

if (quote.kind !== 'evm-hyperlane') {
  throw new Error(`Unexpected quote kind: ${quote.kind}`)
}

console.log(quote.amountAtomic)
console.log(quote.nativeFeeAtomic)
```

`quote.plan` identifies the exact route, amount, recipient, and reviewed
deployment that produced the quote. Keep this value unchanged for execution.

`quote.paused` reports whether any on-chain pause flag on the route read as
paused, with the per-flag detail in `quote.routeStatus`. A UI can still show
the price but should disable submission, because `execute` refuses a paused
route.

A private USDCx mint (`mintMode: 'private'`) also needs a nonce source. A local
Aleo account derives one through the client's identity store, a connected
wallet prepares one, or a legacy caller supplies a scalar. Each is passed under
the `circle` option; see [Private USDCx mints](./docs/private-usdcx-mints.md).

```ts
import { fileXReservePrivateMintIdentityStore } from '@provablehq/aleo-bridge-sdk/node'

const bridge = createBridgeClient({
  environment: 'mainnet',
  clients,
  circle: { privateMintIdentities: fileXReservePrivateMintIdentityStore('.veil/xreserve-private-mints.json') },
})
```

### 2. Authorize the source transfer

Execution may request more than one wallet transaction. An ERC-20 route can
require an approval before its bridge deposit. The result contains the latest
receipt and every transaction identifier already submitted.

```ts
const execution = await bridge.execute({
  plan: quote.plan,
  onCheckpoint(checkpoint) {
    saveCheckpoint(checkpoint)
  },
})
```

Once a source transaction has been submitted, do not call `execute` again for
the same transfer. Use the returned receipt while the application remains open,
or recover from the latest checkpoint after an interruption.

Before asking the wallet for anything, `execute`, `resume`, and `complete`
read the route's on-chain pause flags and throw `BridgeRoutePausedError` when
one is set. The
error extends `BridgeError`, names the paused program or contract in its
message, and carries the full `status`. A flag that cannot be read does not
block, since the chain enforces the pause either way. Pass
`skipRouteStatus: true` to skip the reads when the application already checked
`getRouteStatus`.

```ts
import { BridgeRoutePausedError } from '@provablehq/aleo-bridge-sdk'

try {
  await bridge.execute({ plan: quote.plan })
} catch (error) {
  if (error instanceof BridgeRoutePausedError) {
    console.error(error.message)
    // Bridge route hyperlane:aleo/eth->ethereum/eth is paused on chain: hyp_warp_token_eth_v2.aleo/pause[true]
  }
}
```

### 3. Follow the transfer

`wait` reads source confirmation, provider processing, and destination delivery
where the route exposes verifiable evidence. It does not request another
signature or submit a transaction.

```ts
let progress = await bridge.wait({
  progress: {
    next: 'wait',
    plan: quote.plan,
    receipt: execution.receipt,
  },
})
```

The `next` field is the only value an application needs to select the next
lifecycle action:

| `progress.next` | Caller action |
| --- | --- |
| `done` | Show completion. No further wallet action is required. |
| `failed` | Show the reported failure. Do not repeat a transaction that already succeeded. |
| `wait` | Call `wait` again when polling stopped at an application-selected status. |
| `resume` | Ask the source wallet to submit the remaining source operation. |
| `complete` | Ask the Aleo recipient to authorize a private USDCx mint. |

`resume` is used when work such as an ERC-20 approval succeeded but the source
deposit was not submitted. It does not repeat the confirmed approval.

```ts
if (progress.next === 'resume') {
  const resumed = await bridge.resume({ progress })
  progress = await bridge.wait({
    progress: {
      next: 'wait',
      plan: progress.plan,
      receipt: resumed.receipt,
    },
  })
}
```

`complete` applies only to an Ethereum USDC deposit that selected a private
USDCx mint. Circle first attests the deposit. The Aleo recipient then authorizes
one destination transaction that creates the private record.

```ts
if (progress.next === 'complete') {
  const destination = await bridge.complete({
    progress,
  })
  progress = await bridge.wait({
    progress: {
      next: 'wait',
      plan: progress.plan,
      receipt: destination.receipt,
    },
  })
}
```

## Recover after an interruption

A checkpoint contains the public transfer intent and transaction identifiers
needed to find the transfer again. It excludes private keys, Aleo record
plaintext, proofs, and private-mint secret nonces.

A locally derived private mint checkpoints only its public commitment; restore
the same identity store with the checkpoint. See
[recovering a private mint](./docs/private-usdcx-mints.md#recover-after-a-restart).

The SDK calls `onCheckpoint` at supported submission boundaries. The callback
does not imply a storage system. A browser can use IndexedDB or local storage;
a server can use a database or file. Applications that stay open can keep the
receipt in memory and omit the callback.

```ts
await bridge.execute({
  plan: quote.plan,
  onCheckpoint(checkpoint) {
    localStorage.setItem('bridge-checkpoint', JSON.stringify(checkpoint))
  },
})
```

After a restart, `recover` reconstructs the plan and checks existing network or
provider state. It never signs, submits, or repeats a transaction.

Upgrade recovery services before deploying applications that write checkpoints
with a newer registry version. The current SDK accepts unchanged routes from
reviewed prior registry snapshots; older SDKs reject checkpoints written with the
new registry version. Keep saved checkpoints intact rather than rewriting their
version labels.

```ts
const checkpoint = JSON.parse(localStorage.getItem('bridge-checkpoint')!)
let progress = await bridge.recover({ checkpoint })

if (progress.next === 'wait') {
  progress = await bridge.wait({ progress })
}
```

The application then handles `progress.next` by the same table above. Legacy
callers that supply `privateMintSecretNonce` must store it separately because it
is intentionally absent from the checkpoint.

For CCTP, an unavailable approval stays pending: an RPC returning `null` does
not prove that a transaction was dropped. After reconciling the original in the
wallet and confirming a replacement approval, explicitly select it:

```ts
const recovered = await bridge.recover({
  checkpoint,
  circle: {
    approvalReplacement: {
      originalTransactionId: originalApprovalHash,
      replacementTransactionId: confirmedApprovalHash,
    },
  },
})
const updated = createBridgeCheckpoint(recovered.plan, recovered.receipt)
```

Persist `updated` before resuming. Recovery verifies the replacement's successful
receipt, signer, token, spender, and amount; it retains the original hash in
`source.replacedApprovalTransactionIds`. It does not submit another approval and
rejects replacement selection while the original transaction is visible or after
the burn was submitted.

If Circle omits the forwarding transaction hash for an already-minted CCTP
transfer, status checks search the newest 10,000 destination blocks in batches of
1,000 and verify the discovered receipt and USDC mint. Custom EVM clients need
`getBlockNumber` and must honor `getLogs` topics for this fallback. If the mint is
older or cannot be found, retain the checkpoint and supply its verified destination
transaction hash in `checkpoint.destination.transactionId` before recovering.
Terminal receipts return without provider polling.

## Use private assets on Aleo

Hyperlane routes mint wrapped assets into public Aleo balances and spend public
balances when bridging out of Aleo. Shielding and unshielding let the same asset
move between that public balance and a private Aleo record.

### Unshield before bridging out through Hyperlane

The default outbound Hyperlane path spends public tokens. To retain that flow, convert
the amount into the account's public balance before quoting and executing the
bridge transfer.

```ts
const conversion = await bridge.unshield({
  asset: { chain: 'aleo', asset: 'sol' },
  amount: '0.01',
})

console.log(conversion.transactionId)
```

The Aleo wallet selects a sufficient record when it supports wallet-side record
requests. A local-key caller must supply the encoded record because a local
account cannot resolve a wallet-side record request. Wait for the Aleo
transaction to be accepted before spending the resulting public balance.

Private USDCx can be burned directly by the xReserve private withdrawal flow.
It does not need to be unshielded first.

### Shield an asset for private use on Aleo

After a Hyperlane transfer arrives, its Aleo balance is public. Convert any
amount that should be held or spent privately into a record owned by the Aleo
account.

```ts
const conversion = await bridge.shield({
  asset: { chain: 'aleo', asset: 'sol' },
  amount: '0.01',
})

console.log(conversion.transactionId)
```

Shielding and unshielding each submit an Aleo transaction and incur an Aleo
transaction fee. They are separate from bridge delivery. A failed privacy
conversion does not repeat or reverse the completed cross-chain transfer.

The default registry supports these conversions for wrapped ETH, WBTC, USDT,
and SOL through their ARC-20 programs, and for USDCx through its ARC-22
transfers. ARC-22 unshielding and private xReserve burns resolve compliance
proofs automatically when `merkleProof` is omitted or `null`.

## Complete examples

The packaged [agent guide](./skills/SKILL.md) explains how to discover and run
examples from an installed SDK. Resolve it with
`require.resolve('@provablehq/aleo-bridge-sdk/skills/SKILL.md')`.

The [bridge tutorial](./examples/README.md) explains configuration,
safe read-only runs, mainnet authorization, checkpoints, and each provider's
observable completion boundary.

| Transfer | Example |
| --- | --- |
| Ethereum ETH → Aleo ETH | [`eth-to-aleo.ts`](./examples/eth-to-aleo.ts) |
| Ethereum WBTC → Aleo WBTC | [`wbtc-to-aleo.ts`](./examples/wbtc-to-aleo.ts) |
| Aleo ETH → Ethereum ETH | [`eth-to-ethereum.ts`](./examples/eth-to-ethereum.ts) |
| Aleo WBTC → Ethereum WBTC | [`wbtc-to-ethereum.ts`](./examples/wbtc-to-ethereum.ts) |
| Aleo USDT → Ethereum USDT | [`usdt-to-ethereum.ts`](./examples/usdt-to-ethereum.ts) |
| Solana SOL → Aleo SOL | [`sol-to-aleo.ts`](./examples/sol-to-aleo.ts) |
| Aleo SOL → Solana SOL | [`sol-to-solana.ts`](./examples/sol-to-solana.ts) |
| Ethereum USDC → Aleo USDCx | [`usdc-to-usdcx.ts`](./examples/usdc-to-usdcx.ts) |
| Aleo USDCx → Ethereum or Arc USDC | [`usdcx-to-usdc.ts`](./examples/usdcx-to-usdc.ts) |

Each script quotes mainnet state and exits without submitting by default. The
script prints the exact acknowledgement required to authorize real funds.

<a id="automatic-compliance-proofs"></a>

## Verulink ALEO and BSC

The two public routes use native Aleo credits and Verulink wrapped ALEO on BSC.
They require read access to **both** chains. Aleo → BSC requires an Aleo source
wallet and a BSC claim wallet; BSC → Aleo requires a BSC source wallet and an
Aleo claim wallet. A compatible Veil Aleo wallet adapter and any EVM adapter
supported by this package can provide these capabilities. The BSC wallet needs
**BNB** for gas: wrapped ALEO cannot pay for the claim, approval, or return burn.

`quote` reads the deployed peer configuration, active flags, fee rate, and
minimum/maximum amounts. Fees use integer microcredits:
`fee = floor(gross * rate / 100000)`. Minimums apply to the amount after that
fee. Source and destination network fees remain unpriced. Execution rereads
the fee before submission and refuses an increase over the quoted output.
The BSC contract has no caller-supplied fee ceiling; a change between the last
read and mining cannot be bounded by this SDK.

`execute` submits `token_send_public` on Aleo, or approves the full gross
wrapped amount and calls `publicTokenSend` on BSC. Aleo publishes packets in
the bridge program's `out_packets` mapping; BSC emits `PacketDispatched`.
The SDK reconstructs the packet from that source evidence, then retrieves
attestor signatures from Verulink's public collector. The collector is still
an availability dependency even though quotes and submissions use contracts
directly. Its claimed status and signature count are never trusted.

`getStatus` and `wait` verify the current destination attestor membership,
quorum, and signatures before returning `next: 'complete'`. `complete`
submits the destination claim. BSC → Aleo signature verification loads the
optional `@provablehq/sdk` package; install it for this direction, including
read-only status calls once signatures are available. Only positive screening
quorums are submitted. Destination consumption alone does not prove delivery:
completion verifies the actual recipient transfer, and reports screening
holding separately as a failed public delivery.

Persist every `onCheckpoint` callback before returning. Recovery from a source
transaction hash does not repeat the transfer. Prepared Aleo source/claim
transactions can be rebroadcast with their original identifiers after their
inputs have been checked. **Approval-only BSC recovery refuses automatic
resubmission**, because an approval hash cannot establish whether a later burn
is pending. Reconcile the wallet's source transaction hash first. If an EVM
wallet submission throws before returning a hash, do not call it again until
the wallet history is reconciled. The runnable example saves an attempt marker
before each wallet boundary to retain this uncertainty after a crash.

See [the round-trip example](./examples/verulink-roundtrip.ts) for a preview-first
20-ALEO journey with durable state, gas checks, and return of the actual amount
received. Mainnet metadata is pinned to the
[reviewed BSC deployment revision](https://github.com/venture23-aleo/verulink/tree/4307bfbdf414a84205ec426d5bddc1dff0a2ebfc).


## Compliance

ARC-22 unshielding and private xReserve burns use Merkle exclusion proofs to
prove in zero knowledge that the signer's private address is not on the asset's
freezelist.

Callers construct these Merkle exclusion proofs locally, through the SDK or
connected wallet, and supply them as private inputs to Aleo's zk-SNARKs. The
Merkle checks run during transaction proving; the network verifies the resulting
zero-knowledge proof. This establishes that the signer is absent from the
freezelist without publicly revealing the signer or the Merkle paths. These
compliance checks preserve the signer's privacy; the recipient of an unshield
operation remains public.

Compliance proof generation is enabled by default in the Bridge SDK.
With a local SDK client or a compatible wallet connected with the required
algorithm grants, callers need no manual proof generation, provider, or cache.
Omit `merkleProof` or pass `null` to use the default; explicit proof inputs are
only needed to override that behavior.

### Functions that require compliance proof inputs

Each operation below takes one `[MerkleProof; 2]` bundle: two Merkle paths
proving that the signer is absent from the asset's freezelist.

| Public function | When a proof is required | Program function |
| --- | --- | --- |
| `bridge.unshield()` (also exported as `unshield()`) | Unshielding an ARC-22 asset such as USDCx | `transfer_private_to_public` |
| `bridge.execute()` | An outbound Aleo USDCx xReserve burn with `mode: 'private'`, which is the default | `private_burn` |
| `xreserve.aleoToEvm.execute()` | The standalone helper for the same private xReserve burn | `private_burn` |

The proof subject is always the signer, including when the public unshield
recipient differs. ARC-20 unshielding, `bridge.shield()`, and xReserve burns with
`mode: 'public'` or `mode: 'public-as-signer'` take no Merkle exclusion proof.

### Automatic generation

For local accounts, pass the full Veil wallet client created by
`@provablehq/veil-aleo-sdk` to `createAleoClient({ publicClient, account: walletClient })`.
Bridge reads the current freezelist root and tree through `publicClient` and
uses the wallet client's SDK generator to construct and verify the signer's witness. It reuses
cached trees and proofs while the root is unchanged, checking the root before
each operation. The in-memory cache is bounded to 16 lists and 256 subjects per
list per client. An empty list uses a constructed witness; frozen subjects,
invalid roots, and stale indexer trees fail before submission.

### Optional proof inputs

`merkleProof` accepts `ComplianceProofs`, with exactly one bundle for either
operation:

| Input | Meaning |
| --- | --- |
| Omitted or `null` | Generate locally or insert a wallet-derived request. |
| `proof` or `[proof]` | Use one encoded `[MerkleProof; 2]` string. |
| `[{ freezelistProgram, address, proof }]` | Find the encoded bundle for the reviewed list and signer. |
| `async ({ freezelistProgram, address }) => proof` | Invoke a provider for the signer's bundle. |
| `bridgeFreezelistProofRequest({ registry, asset })` | Explicitly request wallet derivation. |

A provider may also return a pair of `{ siblings, leaf_index }` Merkle paths
or a signer-only wallet request. Providers and annotated proofs require the
wallet client's `account.address`. Supplied proofs retain responsibility for
freshness and bypass automatic root reads. Local accounts reject wallet
requests. Existing literal strings and wallet requests remain supported.

`buildXReserveBurnCall` stays synchronous and makes no network requests. It
accepts a literal or one-element tuple, or inserts a wallet request when omitted.
Use `bridge.execute` or `xreserve.aleoToEvm.execute` for providers, annotated
proofs, or automatic local generation.

The standalone burn helper takes the public client explicitly for automatic
local proofs: `xreserve.aleoToEvm.execute(walletClient, { plan, userRecord, publicClient })`.
`bridge.execute` uses its configured Aleo public client. Supplied proofs and
wallet-derived requests do not require network capabilities on the wallet client.

### Resolve freezelist proofs inside a connected wallet

Wallet accounts receive a `program-freezelist-exclusion-proof` request by default
in ARC-22 unshielding and private xReserve burns. A request requires a wallet that implements the algorithm and a
connect-time grant for its exact program, function, and zero-based input slot.
The wallet resolves the current list and proof during execution and owns its cache.

```ts
import {
  DEFAULT_BRIDGE_REGISTRY,
  unshieldFreezelistProofGrant,
} from '@provablehq/aleo-bridge-sdk'

const registry = DEFAULT_BRIDGE_REGISTRY
const asset = { chain: 'aleo', asset: 'usdcx' }
const algorithmsAllowed = [unshieldFreezelistProofGrant({ registry, asset })]
// Supply algorithmsAllowed when connecting the compatible wallet, then:
await bridge.unshield({
  asset,
  amount: '2.5',
})
```

For private xReserve burns, use
`xReserveBurnFreezelistProofGrant({ registry, plan: quote.plan })` when connecting
the wallet, then omit `merkleProof` from `bridge.execute`. The grant targets the current
registry's wrapper `private_burn` input 4; unshield grants target the token's
`transfer_private_to_public` input 3. Public burns and shielding need no derived
proof slot. The [wallet example](./examples/wallet-freezelist.ts) prepares the
private-burn record request and grant together without submitting a transaction.

Bridge proof requests MUST omit `args.address`: these operations prove the
wallet signer, and the public unshield recipient is not the proof subject.
Derived requests naming another algorithm or list are rejected before proving.

The default registry identifies `usdcx_freezelist.aleo` on mainnet and
`test_usdcx_freezelist.aleo` on testnet. For other ARC-22 assets, provide the
reviewed `asset.privacy.freezelistProgram` in the injected registry before using
automatic, annotated, provider, or wallet-derived proofs. Neither token nor
wrapper names are used to infer a list. The same registry MUST be supplied to
the helpers and bridge client.

Private Hyperlane outbound calls can instead spend a token and dispatch credits
record directly, with a signer proof and the freshly validated token fee. See
[private outbound execution and recovery](docs/hyperlane-private-mint.md#execute-a-private-outbound-transfer)
for reviewed metadata, wallet grants, local selection, and safe retries.
