# Swapping: discover pools and swap privately

Goal: find live pools, quote a route, and execute private swaps — one at a
time or several concurrently. Prerequisite: [startup.md](./startup.md)
passed (exit 0, private holdings visible).

A private swap is two transactions: `swap()` submits the request and
returns a `SwapHandle`; `claimSwapOutput()` later withdraws the output to a
private record. Claims are covered in [collecting.md](./collecting.md) —
this runbook ends with persisted handles.

The session generates required freezelist witnesses automatically at execution
and reuses them while the on-chain root is unchanged. No proof provider is needed
for the known deployments. See the SDK's [proof configuration](../README.md#freezelist-proofs)
for custom wrapper mappings or externally computed witnesses.

## Quote handoff

For new SDK integrations, use the configured API estimate through `client.quote`
and pass the returned object directly to `client.swap`:

```ts
const quote = await client.quote({ from: 'USDCx', to: 'ETH', amountIn: '1.5' })
const handle = await client.swap({ quote })
```

Quote inputs accept decimal strings in token units or bigint in raw units.
The route can contain 1–3 hops; dispatch is automatic. Quotes expire after
60 seconds, reject missing estimates or zero minimum output, and carry their
exact minimum into execution. Quote creation reads only API metadata and routing;
execution checks route pools on chain. Wallet callers must pass `tokenRecord`.
The manual flows below remain available. Claims still use `claimSwapOutput`
with the returned handle and any required program imports.

## Discovery

Everything a swap needs comes from three reads:

```ts
import { loadSession } from '@provablehq/shield-swap-cli/session'

const { client, account } = await loadSession()

// What the account can sell (private side funds swaps).
const balances = await client.getBalances()
const funded = Object.entries(balances).filter(([, b]) => b.private > 0n)

// Pools whose input token the account holds, with live liquidity.
const pools = (await client.api.getPools({ limit: 50 })).data
const candidates = []
for (const pool of pools) {
  const holdIn = funded.find(([id]) => id === pool.token0 || id === pool.token1)
  if (!holdIn || !pool.token0_info?.amm_token_program || !pool.token1_info?.amm_token_program) continue
  const slot = await client.getSlot({ poolKey: pool.key })
  if (slot && slot.liquidity > 0n) candidates.push({ pool, holdIn, slot })
}
```

Sizing: sell a small fraction of the holding (1–10%) so repeated swaps
don't drain a record, and stay well under the pool's liquidity. Two hard
rules on `amountIn`:

- **Raw atomic units.** The AMM accounts in raw token base units — pass
  `amountIn` as the integer base-unit amount (no decimal scaling, no dust
  flooring; that rule is gone in the new stack).
- **One covering record.** Record selection picks ONE private record big
  enough for `amountIn`; it does not aggregate. After many swaps the change
  fragments — if a swap reports no covering record, lower `amountIn`.

## One private swap

The token in/out are named by their AMM token ids; the SDK resolves whether
they're wrapped and routes through the correct program internally — you never
name a wrapper.

```ts
import { ApiError } from '@provablehq/shield-swap-sdk'
import { formatAmount } from '@provablehq/shield-swap-cli/session'

const { pool, holdIn } = candidates[0]
const [tokenInId, balance] = holdIn
const tokenOutInfo = tokenInId === pool.token0 ? pool.token1_info : pool.token0_info
const amountIn = balance.private / 100n // 1% of the covering record

// Quote → slippage floor. The quote is informational: a missing estimate
// or a 404 ("no executable route … for the requested amount") is fine —
// without expectedOut the swap falls back to a spot-price floor derived
// from slippageBps. UNITS TRAP: the API sometimes formats the estimate as
// a decimal string ("0.5097…") instead of raw base units; only an
// integral string is safe to use as expectedOut — anything else would set
// a wildly wrong slippage floor.
let expectedOut: bigint | undefined
try {
  const route = await client.api.getRoute({
    token_in: tokenInId,
    token_out: tokenOutInfo!.address,
    amount_in: amountIn,
  })
  const est = route.data.estimated_amount_out
  expectedOut = est && /^\d+$/.test(est) ? BigInt(est) : undefined
} catch (err) {
  if (!(err instanceof ApiError && err.status === 404)) throw err
}

// Every write needs an imports map: both pool tokens' program sources PLUS
// the DEX program's own declared imports (the prover does not resolve
// those). resolveDexImports assembles all of it.
const imports = await client.resolveDexImports({ tokenPrograms: [
  pool.token0_info!.amm_token_program!,
  pool.token1_info!.amm_token_program!,
] })

const handle = await client.swap({
  poolKey: pool.key,
  tokenInId,
  amountIn,
  expectedOut,
  slippageBps: 100, // 1%
  imports,
})

// The handle is already persisted: the client reserved the blinded identity
// before submitting and recorded the whole handle after, into the store
// loadSession configured. Nothing to remember, and nothing to forget.
console.log('swap submitted:', handle.transactionId, 'swapId:', handle.swapId)
```

Expect a minute or two: remote proving plus on-chain confirmation.

**Claim immediately.** As soon as the swap transaction lands, collect the
output in the same session — do not leave it for a later sweep. The output
becomes claimable once the swap finalizes (a few blocks after
confirmation), so the first attempts may throw
`SwapOutputNotFinalizedError`; that is normal, retry:

```ts
import { SwapOutputNotFinalizedError } from '@provablehq/shield-swap-sdk'

// Same imports map as the swap.
for (let attempt = 0; attempt < 10; attempt++) {
  try {
    const { amountOut, transactionId } = await client.claimSwapOutput({ handle, imports })
    console.log(`claimed ${formatAmount(amountOut, tokenOutInfo!.decimals, tokenOutInfo!.symbol)} (tx ${transactionId})`)
    // The claim marks the identity `claimed` in the store itself.
    break
  } catch (err) {
    if (!(err instanceof SwapOutputNotFinalizedError)) throw err
    await new Promise((r) => setTimeout(r, 15_000)) // finalize lag — wait and retry
  }
}
```

[collecting.md](./collecting.md) remains the recovery path: anything left
in the state file (a crash between swap and claim, a claim that gave up)
gets swept there.

## Several swaps at once

**Ask before executing.** Concurrency is bounded by what the account
holds: each concurrent swap needs a DIFFERENT input token (one covering
record per token — see below), so the possible concurrent swaps are one
per distinct held token that has a live pool. Before running anything:

1. Discover the candidates — for each token the account holds privately,
   find a pool with liquidity it can trade into (the discovery loop above,
   keeping one entry per input token).
2. Present them to the user in plain language ("you can place up to N
   trades at once: ETH → wUSDCx, wALEO → ETH, …").
3. Ask how many — and which — swaps they want, up to that maximum. Only
   then execute.

The CLI keeps its one-trade-per-input-token limit. An SDK script can submit
several trades selling the same token when `recordManagement.enabled` is true
and enough separate records cover the trades. In a CLI session, setting
`VEIL_INVENTORY_DB` enables coordination with the selected SQLite journal.

Each swap reserves a blinded identity from the session's shared store. Record
selection tries the next eligible candidate if another operation reserves the
first one before proving. Each candidate is tried once; explicit records and
execution failures are not retried. Keep concurrent calls in one process: the
bundled identity store does not coordinate counters between processes.

```ts
// With coordination enabled, same-token trades need one covering record each.
// Otherwise every entry must use a different input token or explicit record.
const results = await Promise.allSettled(swaps.map((s) => client.swap(s)))
```

`Promise.all` rejects on the first failure but the other swaps keep
running server-side — always sweep with
`client.getUnclaimedSwaps()` afterwards and claim everything that confirmed,
regardless of batch errors. Use
`Promise.allSettled` to keep the batch alive past one rejection.

**Claim immediately after the batch.** As each swap confirms, its output
is claimable a few blocks later — claim all of them right away (the same
retry loop as the single-swap recipe, one handle at a time, reusing each
swap's own imports map) instead of deferring to a later session:

```ts
for (const [i, result] of results.entries()) {
  if (result.status !== 'fulfilled') continue
  const handle = result.value
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const { amountOut } = await client.claimSwapOutput({ handle })
      // Display in human units (swaps[i] should carry the out token's decimals/symbol).
      console.log(`claimed ${formatAmount(amountOut, swaps[i]!.outDecimals, swaps[i]!.outSymbol)}`)
      break
    } catch (err) {
      if (!(err instanceof SwapOutputNotFinalizedError)) throw err
      await new Promise((r) => setTimeout(r, 15_000))
    }
  }
}
```

## Multi-hop

When no direct pool connects two tokens, `client.api.getRoute` returns a
multi-hop path (≤ 3 hops) and `client.swapMultiHop` executes it — same
handle-and-claim discipline, with `poolKeys` (plural) and every hop token's
program source in `imports`. The same record and identity rules apply: one
multi-hop swap consumes one input record and one blinded identity, reserved and
recorded for you. The collecting sweep tells the two shapes apart (multi-hop
handles carry `poolKeys`) and claims each with the right action.

## Failure modes

| Symptom | Cause | Remedy |
| --- | --- | --- |
| `requires auth` / 401 | Session missing or expired | `loadSession()` authenticates; it auto-renews. Re-run the script. |
| 403 `redeem an invite code` | Access gate | Back to [startup.md](./startup.md) — redeem a code. |
| No covering record for `amountIn` | Fragmented/small records | Lower `amountIn`, or airdrop again if truly empty. |
| Duplicate blinded address rejection | Concurrent swaps raced the counter scan | Share one identity store instance within the process, or supply distinct explicit identities. |
| Double-spend rejection | Swaps bypassed record coordination and selected the same record | Enable coordination with a shared store, or supply disjoint records. |
| `/route` 404 `no executable route … for the requested amount` | Quote unavailable at that size | Proceed without `expectedOut` (spot floor applies), or resize the trade. |
| `amount_out_min` revert | Price moved past slippage | Re-quote, widen `slippageBps` modestly, retry. |
| Swap confirmed but output missing | Not finalized yet | Normal — claim with the retry loop in [collecting.md](./collecting.md). |


### xStock share amounts

Existing amount inputs remain raw token units, before the xStock UI multiplier.
Do not treat one raw token unit as one share. Explicit CLI share input uses
`swap --amount-shares`; `shares --token NVDAx --shares 1 --json` prepares a raw debit,
and `balances --token NVDAx --shares` displays shares. These require the trusted
`SHIELD_SWAP_XSTOCK_API_URL` protocol v1 authority and Node 22.13+ for transactional
evidence storage. Missing, expired, pending-update,
or regressed evidence MUST stop share conversion; never assume factor one.
Retain the original shares. `swap --amount-shares --execute` re-checks the
multiplier before proving and again before broadcast; a factor or debit change
stops the swap and requires a new quote and review. In SDK code the same holds
for `client.quote({ amountIn: { shares } })` followed by `client.swap({ quote })`. See
[`@provablehq/dex-utils`](../../dex-utils/README.md#xstock) for SDK helpers and storage rules.
