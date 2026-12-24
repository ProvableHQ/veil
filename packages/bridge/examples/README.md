# Bridge tutorial

The bridge client moves assets across reviewed Hyperlane and Circle xReserve
routes. Every transfer follows the same lifecycle:

1. Create chain clients.
2. Quote the transfer and retain its plan.
3. Execute the source transaction.
4. Wait for destination delivery.
5. Resume or complete a transfer only when the returned progress requests it.

The route scripts below run against mainnet. Their default transfer
amounts are listed below, and they remain read-only unless `EXECUTE_BRIDGE`
contains the exact acknowledgement shown below.

For Sepolia ETH ↔ Aleo testnet **private minting and private withdrawal**, follow
the [complete testnet ETH example](./testnet-eth.md). It includes its own reviewed
testnet registry, local signing clients, saved claim identity, and recovery
commands. It uses a separate testnet execution acknowledgement.

For Privy or Dynamic server wallets, start with the
[server-wallet configuration guide](./remote-wallets/README.md). Its examples
configure EVM and Solana clients without signing or submitting.

For inbound private USDCx with a connected wallet, use
[`wallet-private-mint.ts`](./wallet-private-mint.ts) to build the derived nonce
input from a saved wallet preparation. Validate the full preparation against
the reviewed route, amount, source account, recipient, and network, then persist
it durably before calling `bridge.execute`. Pass `circle.walletPreparedDeposit`
through quote, execute, and source resumption; completion additionally requires
`circle.privateMintNonceInput`. The wallet retains the scalar. Configure the wallet's
`shielded-usdcx-secret-nonce` grant for the reviewed wrapper's `private_mint`
input at position 3. See the [private USDCx mint guide](../docs/private-usdcx-mints.md).

For a connected Aleo wallet that implements
`program-freezelist-exclusion-proof`, use
[`wallet-freezelist.ts`](./wallet-freezelist.ts) to prepare the private USDCx burn
inputs and exact connect-time algorithm grant from a quoted plan. This helper
performs no network access and submits nothing. Pass its `algorithmsAllowed`
when connecting the wallet, then pass its `parameters` to `bridge.execute` after
authorization. The wallet selects a token record and derives the signer proof
without exposing either value. The local-key withdrawal script uses Bridge's
automatic proof generation through the configured Provable SDK client.

## Routes covered by the examples

| Script | Route | Protocol | Default amount |
| --- | --- | --- | ---: |
| [`eth-to-aleo.ts`](./eth-to-aleo.ts) | Ethereum ETH → Aleo ETH | Hyperlane | 1 wei |
| [`wbtc-to-aleo.ts`](./wbtc-to-aleo.ts) | Ethereum WBTC → Aleo WBTC | Hyperlane | 1 satoshi |
| [`eth-to-ethereum.ts`](./eth-to-ethereum.ts) | Aleo ETH → Ethereum ETH | Hyperlane | 1 atomic unit |
| [`wbtc-to-ethereum.ts`](./wbtc-to-ethereum.ts) | Aleo WBTC → Ethereum WBTC | Hyperlane | 1 satoshi |
| [`usdt-to-ethereum.ts`](./usdt-to-ethereum.ts) | Aleo USDT → Ethereum USDT | Hyperlane | 3 USDT |
| [`sol-to-aleo.ts`](./sol-to-aleo.ts) | Solana SOL → Aleo SOL | Hyperlane | 1 lamport |
| [`sol-to-solana.ts`](./sol-to-solana.ts) | Aleo SOL → Solana SOL | Hyperlane | 1 lamport |
| [`usdg-ethereum.ts`](./usdg-ethereum.ts) | Ethereum USDG ↔ Aleo USDG | Hyperlane | 1 USDG |
| [`usdg-solana.ts`](./usdg-solana.ts) | Solana USDG ↔ Aleo USDG | Hyperlane | 1 USDG |
| [`usdc-to-usdcx.ts`](./usdc-to-usdcx.ts) | Ethereum USDC → Aleo USDCx | Circle xReserve | 2 USDC |
| [`usdcx-to-usdc.ts`](./usdcx-to-usdc.ts) | Aleo USDCx → Ethereum USDC | Circle xReserve | 2.000001 USDCx |

Network fees and Hyperlane hook payments are separate from the transferred
amount. The xReserve withdrawal sends 2 USDC to Ethereum because the deployed
route retains its 2 USDCx withdrawal fee.

## Install and configure

The examples ship with `@provablehq/aleo-bridge-sdk`. In a new directory using
Node.js 22 or newer, install the example dependencies and copy the complete
example directory so sibling helper imports remain available:

```sh
npm init -y
npm pkg set type=module
npm install @provablehq/aleo-bridge-sdk @provablehq/veil-core @provablehq/veil-aleo-sdk @provablehq/sdk @solana/kit viem
npm install --save-dev tsx typescript @types/node
node -e "const fs = require('node:fs'); const path = require('node:path'); fs.cpSync(path.dirname(require.resolve('@provablehq/aleo-bridge-sdk/examples/README.md')), 'bridge-examples', { recursive: true, errorOnExist: true, force: false })"
cd bridge-examples
npx tsc --noEmit
```

In this repository, use `cd packages/bridge/examples` instead. Run the commands
below from the example directory. Private keys stay in the local process and
are passed through the bridge package's account adapters.

For USDG, skip the key setup below and follow the
[USDG configuration](#send-usdg-between-ethereum-solana-and-aleo); quotes need
no private key, and execution uses the source key variables listed there.

```sh
read -rs EVM_PRIVATE_KEY && export EVM_PRIVATE_KEY
read -rs SOLANA_PRIVATE_KEY && export SOLANA_PRIVATE_KEY
read -rs ALEO_PRIVATE_KEY && export ALEO_PRIVATE_KEY
```

Set only the recipients needed by a route:

```sh
export ALEO_RECIPIENT='aleo1...'
export ETHEREUM_RECIPIENT='0x...'
export SOLANA_RECIPIENT='...'
```

For the other single-asset examples, `ETHEREUM_RPC_URL` is required for Ethereum
routes. `SOLANA_RPC_URL` defaults to `DEFAULT_SOLANA_RPC_URL`, and `ALEO_RPC_URL` defaults to the Provable mainnet
API. Aleo transactions use delegated proving, public fee payment, a five-minute
confirmation timeout, and FeeMaster disabled.

Delegated proving and record scanning run on the Provable gateway, which needs
no credentials.

## 1. Create chain clients

A chain client always exposes public reads. Supplying an account adds its
wallet client and enables actions that sign or submit transactions.

An EVM local key uses `evmPrivateKey`:

```ts
const ethereum = createEvmClient({
  transport: evmHttp(process.env.ETHEREUM_RPC_URL!),
  account: evmPrivateKey(process.env.EVM_PRIVATE_KEY as `0x${string}`),
})
```

A Solana local key uses `solanaKeyPair`:

```ts
const solana = createSolanaClient({
  transport: solanaHttp(process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC_URL),
  account: solanaKeyPair(secretKeyBytes),
})
```

An existing Veil Aleo client passes its native clients directly:

```ts
const nativeAleo = network.createAleoClient({
  privateKey: process.env.ALEO_PRIVATE_KEY!,
  provingMode: 'delegated',
  useFeeMaster: false,
})

const aleo = createAleoClient({
  publicClient: nativeAleo.publicClient,
  account: nativeAleo.walletClient,
})
```

Register clients by chain id:

```ts
const bridge = createBridgeClient({
  environment: 'mainnet',
  clients: { ethereum, aleo },
})
```

Read-only applications may omit accounts. Registry discovery and most status
reads do not need a wallet client. `quote` needs the source public client when
the protocol reads balances, allowances, or fees.

## 2. Quote a route

`quote` validates a transfer against the reviewed route catalog and reads
current provider or network costs where the route exposes them. The caller
names the source asset, destination asset, amount, sender, recipient, and
optional provider. The returned `plan` records the exact transfer that later
actions must use.

```ts
const sender = await ethereum.walletClient!.getAddress()

const quote = await bridge.quote({
  source: { chain: 'ethereum', asset: 'eth' },
  destination: { chain: 'aleo', asset: 'eth' },
  bridgeProtocol: 'hyperlane',
  amount: '0.000000000000000001',
  sender,
  recipient: process.env.ALEO_RECIPIENT!,
})
const plan = quote.plan
console.log(plan.route.id)

if (quote.kind !== 'evm-hyperlane') {
  throw new Error(`Unexpected quote kind: ${quote.kind}`)
}

console.table({
  amountAtomic: quote.amountAtomic.toString(),
  hyperlaneFeeAtomic: quote.nativeFeeAtomic.toString(),
  transactionValueAtomic: quote.nativeValueAtomic.toString(),
})
```

The route id is an output. Applications do not need to construct strings such
as `hyperlane:ethereum/eth->aleo/eth`.

Protocol-specific quote fields remain available after narrowing `quote.kind`.
The top-level action selects the protocol implementation from the validated
route. It does not sign or submit a transaction.

## 3. Execute and wait

`execute` authorizes the source-side operation. It may submit an ERC-20
approval before the bridge transaction when the allowance is insufficient.

```ts
const execution = await bridge.execute({
  plan,
  onCheckpoint(checkpoint) {
    console.log(JSON.stringify(checkpoint))
  },
})

let progress = await bridge.wait({
  progress: {
    next: 'wait',
    plan,
    receipt: execution.receipt,
  },
})
```

`wait` follows source confirmation, provider processing, and verifiable
destination delivery until the transfer finishes or needs another wallet
authorization. It does not sign and does not submit another transaction.

Handle every returned operation explicitly:

```ts
if (progress.next === 'resume') {
  const resumed = await bridge.resume({ progress })
  progress = await bridge.wait({
    progress: { next: 'wait', plan, receipt: resumed.receipt },
  })
}

if (progress.next === 'failed') {
  throw new Error(progress.error)
}

if (progress.next !== 'done') {
  throw new Error(`Unexpected next operation: ${progress.next}`)
}
```

`resume` is used when a confirmed approval exists but the irreversible source
transfer was not submitted. It submits only the remaining source operation.
Calling `execute` again would restart the broader source workflow and is not
the recovery path.

## 4. Persist checkpoints when recovery matters

A checkpoint contains the public transfer intent, registry version, and
transaction identifiers needed to reconstruct progress. It does not contain a
private key, Aleo record plaintext, or private-mint secret nonce.

The SDK does not manage storage. `onCheckpoint` is a callback supplied by the
application:

```ts
await bridge.execute({
  plan,
  onCheckpoint(checkpoint) {
    localStorage.setItem('bridge-checkpoint', JSON.stringify(checkpoint))
  },
})
```

After a restart, recover the plan and receipt from the saved checkpoint:

```ts
const checkpoint = JSON.parse(localStorage.getItem('bridge-checkpoint')!)
let progress = await bridge.recover({ checkpoint })

if (progress.next === 'wait') {
  progress = await bridge.wait({ progress })
}
```

`recover` performs reads only. It reports `wait`, `resume`, `complete`, `done`,
or `failed`; the application decides whether to authorize the requested next
operation. Checkpoint storage is optional when the process can remain alive
for the complete transfer.

## Hyperlane transfers

Hyperlane handles ETH, WBTC, USDT, and SOL routes in these examples. The source
transaction dispatches a message, a relayer delivers it, and `wait` verifies
the destination chain rather than treating an explorer index as canonical.

Run an Ethereum-to-Aleo quote:

```sh
npx tsx eth-to-aleo.ts
```

Run an Aleo-to-Ethereum quote:

```sh
npx tsx eth-to-ethereum.ts
```

Run an Aleo-USDT-to-Ethereum quote:

```sh
npx tsx usdt-to-ethereum.ts
```

Run a Solana-to-Aleo quote:

```sh
export SOLANA_SENDER='...'
npx tsx sol-to-aleo.ts
```

The Solana read-only path accepts `SOLANA_SENDER`. Execution derives the sender
from `SOLANA_PRIVATE_KEY` and rejects a conflicting configured address.

Aleo-origin Hyperlane transfers spend public ARC-20 balances. If the amount is
held in a private record, call `bridge.unshield()` and wait for that Aleo
transaction to be accepted before running the outbound example. The xReserve
private withdrawal can spend a USDCx record directly and does not need this
conversion.

Hyperlane mints inbound Aleo assets into public balances. After delivery, call
`bridge.shield()` when the asset should be held or spent as a private record.
Shielding is a separate Aleo transaction and does not change the completed
cross-chain transfer.

## xReserve transfers

Circle xReserve bridges USDC on Ethereum and USDCx on Aleo. The inbound and
outbound routes have different destination behavior.

### Ethereum USDC to Aleo USDCx

The example defaults to a public mint:

```sh
npx tsx usdc-to-usdcx.ts
```

Set `USDCX_MINT_MODE` to `record` or `private` to select a different Aleo
destination. Public and record mints are relayer-driven. A private mint stops
at `progress.next === 'complete'` after Circle produces an attestation.

`complete` is a separate authorization boundary because it submits the Aleo
private-mint transaction:

```ts
if (progress.next === 'complete') {
  const destination = await bridge.complete({
    progress,
    circle: { privateMintSecretNonce },
    privateFee: false,
  })

  progress = await bridge.wait({
    progress: { next: 'wait', plan, receipt: destination.receipt },
  })
}
```

A custom `USDCX_SECRET_NONCE` must be stored separately. Checkpoints exclude
that secret.

### Aleo USDCx to Ethereum USDC

The outbound example defaults to a private burn:

```sh
npx tsx usdcx-to-usdc.ts
```

Set `USDCX_BURN_MODE=public` to spend the public USDCx balance. Private mode
uses the configured record scanner to select the smallest unspent record that
covers the transfer and derives the current freeze-list exclusion proof.

Ethereum execution also requires `ETHEREUM_RPC_URL`. After Aleo acceptance,
the example polls Ethereum for up to 30 minutes, checks a successful receipt
with a matching xReserve withdrawal or Circle Gateway mint and canonical USDC
transfer, and checks the recipient's balance increase. It prints the Ethereum
transaction hash and net USDC received after two confirmations.

Use a dedicated recipient and **keep it idle during observation**. The provider
does not expose a destination hash tied to the Aleo burn; this is observed
delivery, not cryptographic burn-to-mint attribution. Other matching transfers
or balance activity cause ambiguity and require manual inspection.

The checkpoint, starting block, and balance are saved before submission under
`~/.local/state/veil/examples/usdcx-to-ethereum.json`. Set `WITHDRAWAL_STATE_FILE`
to choose another path. After a timeout or RPC failure, rerun the same command
with the same configuration and state file to follow the existing burn. **Do
not delete pending state or select a new file to retry a transfer.** A new file
starts a new withdrawal. If interrupted before a checkpoint is saved, the
example refuses to reburn until the submission outcome is investigated. A
crashed process may leave a `.lock` file; remove only that lock after confirming
that the original process has stopped. Arc destination mode retains its
provider-handoff behavior; the Arc journey examples verify delivery separately.

The wrapper requires a `[MerkleProof; 2]` non-inclusion witness for its
compliance list. The example omits `merkleProof`: Bridge checks the current
on-chain root and uses the local client's Provable SDK generator to construct
the signer's witness. Trees and verified proofs are cached while that root
remains unchanged; invalid or stale data fails before burn submission.

## Submit a reviewed example

Every script quotes first and exits without submitting by default. After
reviewing the route, amount, balances, and fees printed by the script, enable
the common execution acknowledgement for one command:

```sh
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS \
  npx tsx eth-to-aleo.ts
```

The acknowledgement applies to all example routes. Keep it scoped to a single
command rather than exporting it into a persistent shell profile.

## Durable Solana operator script

Repository contributors can also use the
[Solana operator script](https://github.com/ProvableHQ/veil/blob/main/packages/bridge/scripts/solana-deposit.ts).
It persists checkpoints and recovers from them on the next run. This operator
script is separate from the packaged tutorials and retains its own execution
acknowledgement.

## Arc mainnet USDC to Aleo USDCx

`arc-to-aleo.ts` uses the current quote, execute, wait, resume, and complete
lifecycle. It supports public and private delivery. The default run quotes
2 USDC without submission; set `EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS`
to authorize execution. Recovery checkpoints are printed after submitted steps.

```sh
# Supply EVM_PRIVATE_KEY and ALEO_RECIPIENT through the environment.
pnpm tsx packages/bridge/examples/arc-to-aleo.ts
```

`ARC_RPC_URL` defaults to `https://rpc.mainnet.arc.io` (chain ID `5042`).
Testnet RPCs are rejected. Private delivery additionally requires
`USDCX_MINT_MODE=private` and the recipient's `ALEO_PRIVATE_KEY`.
Optional `USDCX_SECRET_NONCE` must be retained separately for recovery.

Aleo runners use credential-free delegated proving on the edge gateway by
default. `ALEO_PROVING_MODE=local` selects local proving; an optional provisioned
`EDGE_PROVABLE_API_KEY` authenticates with an API-key header. Legacy credentials
use `ALEO_CONSUMER_ID` / `ALEO_DPS_API_KEY` and explicit `ALEO_PROVER_URL` /
`ALEO_SCANNER_URL` gateway overrides.


## Base or Arbitrum → Arc → Aleo and back

`l2-arc-aleo-roundtrip.ts` runs four separately authorized mainnet legs using the
SDK. Set `START_CHAIN=base` or `START_CHAIN=arbitrum`; the fourth leg returns to
that same chain. Aleo receives **public USDCx**, then burns that public balance
on the return leg. This example does not demonstrate private record handling.

| LEG | Transfer | Protocol |
| --- | --- | --- |
| 1 | Base/Arbitrum → Arc | CCTP with forwarding |
| 2 | Arc → Aleo | xReserve public mint |
| 3 | Aleo → Arc | xReserve public burn |
| 4 | Arc → Base/Arbitrum | CCTP with forwarding |

Use dedicated, idle EVM and Aleo accounts throughout the journey. Fund the L2
account with native USDC and ETH for approval/burn gas, and the Aleo account
with public ALEO credits for proving/submission fees. The default starting
amount is 5 USDC (minimum 3); each later leg spends only the previous leg's
observed delivery. Leg 2 leaves 0.10 USDC on Arc for its source gas and the
final CCTP burn. That reserve is an example budget, not a gas-price guarantee.
Fees and reserved gas mean the returned amount is lower than the starting amount.

```sh
export START_CHAIN=base                 # or arbitrum
export EVM_ADDRESS=0x...                # same address on the L2 and Arc
export ALEO_RECIPIENT=aleo1...          # owns the public USDCx balance
export AMOUNT=5
export ROUNDTRIP_STATE_FILE="$HOME/.local/state/veil/examples/base-arc-aleo.json"

# Preview leg 1 with read-only clients; no signing keys are needed.
LEG=1 pnpm tsx packages/bridge/examples/l2-arc-aleo-roundtrip.ts
```

Supply `EVM_PRIVATE_KEY` and `ALEO_PRIVATE_KEY` securely through the environment.
The example checks that each signing key matches the configured address.
Run each command after the preceding leg reports destination receipt:

```sh
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS LEG=1 pnpm tsx packages/bridge/examples/l2-arc-aleo-roundtrip.ts
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS LEG=2 pnpm tsx packages/bridge/examples/l2-arc-aleo-roundtrip.ts
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS LEG=3 pnpm tsx packages/bridge/examples/l2-arc-aleo-roundtrip.ts
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS LEG=4 pnpm tsx packages/bridge/examples/l2-arc-aleo-roundtrip.ts
```

Omit `EXECUTE_BRIDGE` to preview a fresh leg or inspect a saved checkpoint.
RPC overrides are `BASE_RPC_URL`, `ARBITRUM_RPC_URL`, `ARC_RPC_URL`, and
`ALEO_RPC_URL`. Aleo proving uses the same optional gateway/proving settings as
the other examples. Published-package users can copy the shipped examples as
described above and replace the repository path with `bridge-examples/`.

Checkpoints are written atomically with owner-only permissions. After a timeout,
rerun the **same LEG, state file, addresses, and starting amount**. Recovery never
starts a new burn for a saved checkpoint. An attempted submission without a
checkpoint stops for manual chain inspection. Do not delete state to retry.
A process lock prevents concurrent writers; remove a stale `.lock` file only
after confirming that no process is still running. Keep the state file private:
prepared Aleo transaction bytes may be present, although signing keys are not.

CCTP completion verifies the destination mint through the SDK. Public xReserve
status stops at provider handoff; this example separately polls the public
USDCx or Arc USDC balance and records the received amount. **Balance observation
is not a cryptographic source-to-destination proof.** Unrelated activity can
invalidate it, so keep these accounts idle and inspect transaction history if
delivery is ambiguous. The withdrawal estimate is capped at 0.10 USDC before
submission, but the deployed Aleo burn has no on-chain fee cap. Unexpected fees
or partial delivery leave the leg pending rather than spending other balances.

## Send USDG between Ethereum, Solana, and Aleo

[`usdg-ethereum.ts`](./usdg-ethereum.ts) covers Ethereum ↔ Aleo, and
[`usdg-solana.ts`](./usdg-solana.ts) covers Solana ↔ Aleo. Each invocation selects
one transfer direction through Hyperlane on mainnet. USDG has
6 decimals on all three chains: `USDG_AMOUNT=1` means **1 USDG**, not one atomic
unit. Ethereum uses ERC-20 USDG; Solana uses Token-2022 USDG.

Both scripts call [`runArc22Example`](./arc22-hyperlane.ts), which demonstrates
the public SDK lifecycle: `bridge.quote`, `bridge.execute`, `bridge.recover`,
and `bridge.wait`. It saves execution checkpoints and refuses to repeat an
attempted submission whose outcome is unknown.

### Quote either direction

After the [installation steps](#install-and-configure), run these commands from
the example directory. Quotes read live fees without signing or submitting and
need only public addresses. Replace the address placeholders before running.

```sh
# Ethereum USDG → Aleo USDG
USDG_SENDER='0x...' USDG_RECIPIENT='aleo1...' \
  npx tsx usdg-ethereum.ts to-aleo

# Aleo USDG → Ethereum USDG
USDG_SENDER='aleo1...' USDG_RECIPIENT='0x...' \
  npx tsx usdg-ethereum.ts from-aleo

# Solana USDG → Aleo USDG
USDG_SENDER='<Solana wallet address>' USDG_RECIPIENT='aleo1...' \
  npx tsx usdg-solana.ts to-aleo

# Aleo USDG → Solana USDG
USDG_SENDER='aleo1...' USDG_RECIPIENT='<Solana wallet address>' \
  npx tsx usdg-solana.ts from-aleo
```

Set `USDG_AMOUNT` to override the 1 USDG default, using at most six fractional
digits. For Solana, supply the wallet address; the SDK derives its USDG token
account. Aleo deposits mint a public balance. Aleo withdrawals spend public
USDG in `hyp_warp_token_usdg_v2.aleo`; unshield private USDG records separately
before withdrawing.

RPC overrides are `BRIDGE_LIVE_ETHEREUM_RPC_URL`,
`BRIDGE_LIVE_SOLANA_RPC_URL`, and `ALEO_RPC_URL`. Defaults target public mainnet
RPCs. Neither script uses `ETHEREUM_RPC_URL` or `SOLANA_RPC_URL`.

### Send and retain recovery state

Execution needs USDG plus the source chain's native asset for transaction and
Hyperlane delivery fees. Supply only the source key through a secure local
environment; no destination private key is needed.

| Direction | Source key environment variable | Fee asset |
| --- | --- | --- |
| Ethereum → Aleo | `BRIDGE_EVM_PRIVATE_KEY` (32-byte hex, optional `0x`) | ETH |
| Solana → Aleo | `BRIDGE_SOLANA_PRIVATE_KEY` (64-byte base58 keypair or JSON byte array) | SOL |
| Aleo → Ethereum or Solana | `BRIDGE_PRIVATE_KEY` (Aleo private key) | Public Aleo credits |

The source key MUST match `USDG_SENDER`. Aleo sources use the proving settings
described in the [shared ARC-22 example](#bat-usdg-and-zec-live-quotes-transfers-and-recovery).
Ethereum deposits may submit an ERC-20 approval before dispatching USDG.

For example, after configuring the source key, send from Ethereum to Aleo:

```sh
export USDG_SENDER='0x...'
export USDG_RECIPIENT='aleo1...'
export USDG_AMOUNT='1'
export USDG_STATE_PATH='/absolute/private/path/usdg-ethereum-to-aleo.json'

# Inspect the quote first.
npx tsx usdg-ethereum.ts to-aleo

# Sign and submit the transfer, saving checkpoints to USDG_STATE_PATH.
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS \
  npx tsx usdg-ethereum.ts to-aleo

# After interruption, inspect the same transfer without a new submission.
npx tsx usdg-ethereum.ts to-aleo
```

Use the corresponding script and direction above for the other three routes.
Give each new transfer a distinct state path. To recover an existing transfer,
keep its original state path, direction, amount, sender, and recipient. A timeout
does not prove failure; do not delete state or start a second transfer to retry.
Recovery may request `resume` after an approval; re-enable execution with the
same state only when authorizing the remaining source submission. Keep state
files private and follow the shared helper's
[recovery notes](#bat-usdg-and-zec-live-quotes-transfers-and-recovery) for stale
locks and destination-balance verification limits.

<a id="bat-usdg-and-zec-live-quotes-transfers-and-recovery"></a>
<a id="bat-usdg-zec-and-jitosol-live-quotes-transfers-and-recovery"></a>

<a id="bat-usdg-zec-jitosol-and-nvdax-live-quotes-transfers-and-recovery"></a>
<a id="arc22-hyperlane-routes"></a>

## ARC-22 Hyperlane routes: live quotes, transfers, and recovery

`arc22-hyperlane.ts` runs one selected mainnet route. A normal invocation reads
live fees with public addresses and needs no private key. Execution uses public
Aleo balances; private records MUST be unshielded separately first.

| Asset | Supported directed route IDs |
| --- | --- |
| BAT | `hyperlane:ethereum/bat->aleo/bat`, `hyperlane:aleo/bat->ethereum/bat` |
| BAT | `hyperlane:solana/bat->aleo/bat`, `hyperlane:aleo/bat->solana/bat` |
| USDG | `hyperlane:ethereum/usdg->aleo/usdg`, `hyperlane:aleo/usdg->ethereum/usdg` |
| USDG | `hyperlane:solana/usdg->aleo/usdg`, `hyperlane:aleo/usdg->solana/usdg` |
| ZEC | `hyperlane:solana/zec->aleo/zec`, `hyperlane:aleo/zec->solana/zec` |
| jitoSOL | `hyperlane:solana/jitosol->aleo/jitosol`, `hyperlane:aleo/jitosol->solana/jitosol` |
| NVDAx | `hyperlane:solana/nvdax->aleo/nvdax`, `hyperlane:aleo/nvdax->solana/nvdax` |
| HYPE | `hyperlane:hyperevm/hype->aleo/hype`, `hyperlane:aleo/hype->hyperevm/hype` |
| PAXG | `hyperlane:ethereum/paxg->aleo/paxg`, `hyperlane:aleo/paxg->ethereum/paxg` |
| PAXG | `hyperlane:solana/paxg->aleo/paxg`, `hyperlane:aleo/paxg->solana/paxg` |
| TSLAx | `hyperlane:solana/tslax->aleo/tslax`, `hyperlane:aleo/tslax->solana/tslax` |
| SPYx | `hyperlane:solana/spyx->aleo/spyx`, `hyperlane:aleo/spyx->solana/spyx` |
| QQQx | `hyperlane:solana/qqqx->aleo/qqqx`, `hyperlane:aleo/qqqx->solana/qqqx` |

jitoSOL uses 9 decimals on both chains. Its routes are registered as active,
while on-chain pauses independently gate mints and burns. Unpause the deployment
before attempting a transfer; the SDK's existing pause checks apply. Aleo
shield/unshield calls use `shield_arc22_jitosol.aleo`; automatic unshield proofs
target `shield_arc22_freezelist.aleo`.

NVDAx uses 8 decimals on both chains and Token-2022 collateral on Solana.
Its reviewed mint has no transfer fee and no active transfer hook. Amounts use
raw mint units without applying the scaled UI amount multiplier. Public Aleo
balances and privacy conversions use `shield_arc22_nvdax.aleo`, with
`shield_arc22_freezelist.aleo` for automatic unshield proofs. See the
[deployment guide](../docs/nvdax.md) for the pinned accounts and source snapshot.

HYPE, PAXG, TSLAx, SPYx, and QQQx use their admin programs as Aleo owners.
Mint/burn permissions and on-chain pauses still apply. HYPE is native on HyperEVM; Solana PAXG has 6 decimals and
Ethereum/Aleo PAXG has 18. The xStocks use 8 decimals without scaled UI
multipliers. See the [deployment notes](../docs/set-b.md).

From the repository root after building the workspace packages:

```sh
export BRIDGE_ARC22_ROUTE_ID='hyperlane:solana/zec->aleo/zec'
export BRIDGE_ARC22_AMOUNT='0.0001'
export BRIDGE_ARC22_SENDER='<source address>'
export BRIDGE_ARC22_RECIPIENT='<destination address>'
pnpm exec tsx packages/bridge/examples/arc22-hyperlane.ts
```

Change the route and addresses to use any row above. `0.0001` is representable on
both ends of every route. BAT has 18 decimals on Ethereum/Aleo but 8 on Solana:
amounts involving Solana MUST fit 8 decimals. For SPL quotes, `amountLamports` is
historically named but contains token atomic units; `totalLamports` contains only
SOL for fees and rent, excluding the tokens.

RPC overrides are `BRIDGE_LIVE_ETHEREUM_RPC_URL`, `BRIDGE_LIVE_SOLANA_RPC_URL`,
`BRIDGE_LIVE_HYPEREVM_RPC_URL`, and `ALEO_RPC_URL`. Defaults target public mainnet RPCs. To execute, supply only
the source key through an existing secure environment: `BRIDGE_EVM_PRIVATE_KEY`
(hex), `BRIDGE_SOLANA_PRIVATE_KEY` (64-byte base58 keypair or JSON byte array), or
`BRIDGE_PRIVATE_KEY` (Aleo). Aleo proving uses the existing `ALEO_PROVING_MODE`,
`ALEO_PROVER_URL`, and optional gateway authentication settings.

```sh
export BRIDGE_ARC22_STATE_PATH='/absolute/private/path/zec-deposit.json'
EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS \
  pnpm exec tsx packages/bridge/examples/arc22-hyperlane.ts
```

Execution saves a checkpoint before waiting, then recovers with a fresh client
that has no signing capabilities. Keep the same state path, route, amount, sender,
and recipient on restart. Omit `EXECUTE_BRIDGE` to recover without authorizing a
remaining source submission. A timeout retains state and MUST NOT be treated as
permission to start a second transfer. A saved attempted submission without a
checkpoint refuses automatic retries. A `.lock` file prevents concurrent runs;
after a killed process, inspect its chain outcome before removing a stale lock.
Checkpoint files can contain prepared transaction data; keep them private.

The example reports completion only when SDK delivery verification succeeds.
Aleo-to-EVM/Solana currently uses the SDK's recipient
balance-increase fallback, which can be confused by unrelated incoming transfers;
use an isolated recipient for a live probe.

## Public ALEO ↔ BSC through Verulink

`verulink-roundtrip.ts` previews both legs by default. It requires public
`ALEO_ADDRESS` and `BSC_ADDRESS`; `AMOUNT` defaults to 20 ALEO. Optional RPC
overrides are `ALEO_RPC_URL` and `BSC_RPC_URL`.

```sh
node --import tsx packages/bridge/examples/verulink-roundtrip.ts
```

Execution additionally requires `ALEO_PRIVATE_KEY`, `EVM_PRIVATE_KEY`, and
`EXECUTE_BRIDGE=I_UNDERSTAND_THIS_MOVES_REAL_FUNDS`. Supply credentials through
the environment, never command arguments or committed files. Fund public ALEO
plus Aleo transaction fees and at least 0.001 BNB before execution. BNB is a
conservative example reserve, not a fixed bridge fee.

State defaults to `~/.local/state/veil/examples/verulink.json`; override with
`ROUNDTRIP_STATE_FILE`. Reuse the same accounts, amount, and state file after
an interruption. Do not delete submission-attempt markers to force a retry.
A stale lock requires checking that the original process has stopped first.
The second leg uses the first leg's verified net amount, and completes only
after an accepted public ALEO transfer to the original account.

## Private Hyperlane delivery

[`private-hyperlane.ts`](./private-hyperlane.ts) accepts an injected bridge client
with a reviewed private-claim route and a wallet-issued address encoding. It
quotes by default; explicit execution follows message delivery, submits the
private claim, and verifies acceptance. See [deployment requirements and wallet grants](../docs/hyperlane-private-mint.md).

The same example exposes `recoverPrivateHyperlaneExample` for read-only recovery
from the Aleo `claimable` mapping, including when source transaction/message ids
are unavailable. The guide also demonstrates bounded discovery of existing
address encodings by counter without Circle API requests.

`quotePrivateHyperlaneOutboundExample` reads a reviewed private outbound fee
mapping, reports gross token funding and net destination tokens, and sums both
private dispatch hook payments. It is read-only. `runPrivateHyperlaneOutboundExample` adds explicit private
execution and net delivery tracking while the existing public outbound examples
retain their behavior. Local records and proved transactions use checkpoint
recovery; wallet records remain selected privately in the wallet.
