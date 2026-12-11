# @provablehq/dex-utils

Veil actions and exact math for instruments that are specific to one exchange
or issuer. Each instrument lives in its own folder and ships as its own subpath
export, so a consumer imports only the domain it uses and no new package is
needed for the next one.

| Subpath | Contents |
| --- | --- |
| `@provablehq/dex-utils/xstock` | xStock multiplier actions and exact share conversion |

Every domain follows the same Veil action model: operations are
`(client, params)` functions, a decorator binds them with `client.extend()`,
the network comes from the client's transport, and values carried between calls
are plain serializable data. Shield Swap and the bridge SDK both build on this
package; neither depends on the other.

## xStock

An xStock token's displayed share count is its raw balance times an
issuer-controlled multiplier:

```
shares = atomic / 10^decimals × multiplier
```

The chain only ever sees raw units. A transaction sized with a stale multiplier
is valid on chain and wrong for the user, so the multiplier has to be read from
a trusted authority and confirmed again before signing.

| Quantity | Unit |
| --- | --- |
| Records, bridge transfers, AMM execution, fees, slippage bounds | Raw atomic units |
| Existing bridge decimal amounts and DEX route API amounts | Raw token units (`atomic / 10^decimals`) |
| Explicit xStock UI amount | Shares (`atomic / 10^decimals × multiplier`) |

### Reading a multiplier

```ts
import { createClient, http } from '@provablehq/veil-core'
import { xstockActions, formatXstockShares, parseXstockShares } from '@provablehq/dex-utils/xstock'

const client = createClient({ transport: http('mainnet') })
  .extend(xstockActions({ baseUrl: walletServicesUrl, store }))

// Display: show a raw balance as shares.
const multiplier = await client.getXstockMultiplier({ token: 'shield_arc22_nvdax.aleo' })
console.log(formatXstockShares(rawBalance, multiplier))

// Signing: size a debit from shares. Requires the durable store.
const fresh = await client.getXstockMultiplier({ token: 'shield_arc22_nvdax.aleo', forSigning: true })
const debit = parseXstockShares('1', fresh) // bigint atomic units, rounded down
```

`getXstockMultiplier` returns an `XstockMultiplier`: a frozen, JSON-serializable
reading that names its network, token, source mint, decimals, value, and
validity window. Store it, send it to another process, and hand it back later.

A display reading comes from the authority's batch endpoint and works with the
default in-memory store. `forSigning: true` requests a fresh, identity-bound
observation that is at most thirty seconds old, rejects any pending issuer
update, and commits the observation to the durable store. Without a durable
store it fails with `persistence-required`.

### Sizing and confirming a share amount

A transaction sized from shares goes through three steps. These are the
building blocks under Shield Swap's `quote({ amountIn: { shares } })` and
`swap({ quote })`, and under the bridge's `quote({ amount: { shares } })` and `execute`.
An SDK or application composing its own transaction uses them directly.

```ts
// 1. Size the raw amount. Keep `shares` and `multiplier` with it as plain data.
const { amount, shares, multiplier } = await client.xstockSharesToToken({
  token: 'shield_arc22_nvdax.aleo', shares: '1',
})

// 2. Confirm before signing, and again before broadcast.
const onProgress = await client.recheckXstockSharesOnBroadcast({ shares, multiplier, amount })

// 3. Write with the raw amount and the guarded progress handler.
await client.writeContract({ ...request, onProgress })
```

| Action | What it does |
| --- | --- |
| `xstockSharesToToken` | Reads a signing-grade multiplier (or takes one) and returns `{ amount, shares, multiplier }`. |
| `assertXstockMultiplierIsCurrent` | Re-reads the authority. Returns the latest reading, or throws `XstockMultiplierChangedError` when the factor or the rounded debit changed. |
| `recheckXstockSharesOnBroadcast` | Runs `assertXstockMultiplierIsCurrent` now and returns a progress handler that runs it again at `transaction-prepared`, before a local account broadcasts. |
| `checkXstockMultiplier` | The non-throwing form: reports `{ current, latest }` for a multiplier alone. |

`{ shares, multiplier }` is the `XstockShares` type. Shield Swap attaches it to
a quote as `quote.xstockShares` and the bridge to a plan as `plan.xstockShares`.
`verifyXstockShares({ shares, multiplier, amount })` checks, without a network
call, that a stored amount is still what its share data rounds to.

On `XstockMultiplierChangedError`, size the amount again from `error.latest`
and obtain a new review. A wallet account proves and broadcasts in one step, so
it gets the first confirmation only; a wallet host enforces its own check at
its authorization boundary.

`recheckXstockSharesOnBroadcast` takes an optional `check(latest)` for the host's own
identity rule, such as "this reading still names the token being swapped". It
runs on every fresh reading and vetoes by throwing.

### Share math without the authority

`formatXstockShares` and `parseXstockShares` are pure. They accept either a
reading or a bare factor, so a caller with a multiplier from another source can
do the arithmetic alone:

```ts
parseXstockShares('1', { value: '1.25', decimals: 8 })        // 80000000n
formatXstockShares(100000000n, { value: '1.25', decimals: 8 }) // '1.25'
```

Conversion is exact decimal arithmetic on `bigint`; nothing passes through
JavaScript `Number`. Share input divides by the factor and rounds down. The
result must be a positive u128. A reading is checked against its validity
window and pending-update time; a bare factor is used as given. A missing
multiplier is an error and is never treated as factor one.

MAX and raw-unit inputs keep the exact atomic spend fixed. Display their shares
with `formatXstockShares` instead of converting a rounded displayed balance
back to atomic units.

### Standalone actions

Each action also runs without the decorator by passing the wiring explicitly:

```ts
import { createXstockContext, getXstockMultiplier } from '@provablehq/dex-utils/xstock'

const xstock = createXstockContext({ baseUrl: walletServicesUrl, store })
const multiplier = await getXstockMultiplier(client, { token: 'shield_arc22_nvdax.aleo', xstock })
```

### Authority and evidence

The authority is the Wallet Services protocol v1 API at the configured
`baseUrl`: `/common/xstocks/registry`, `/observations`, and `/observation`.
There is no default origin. The registry binds an Aleo network, a canonical
program and token index, eight decimals, and a Solana source mint. Token
identity is never learned from a symbol or from DEX discovery, and a missing
binding does not establish that a token is ordinary.

Signing-grade reads require a shared durable `XstockEvidenceStore`:

- Key by `xstockSourceKey(source)`, which includes the source network and mint,
  across aliases and signing accounts. Do not clear evidence on logout.
- `read(source)` returns the stored state; a missing source is
  `emptyXstockEvidenceState()`.
- `update(source, reducer)` atomically reads the latest state, runs the
  synchronous reducer, commits its result, and resolves only after commit. A
  rejected update leaves state unchanged.
- Persist the complete `{ generation, revision, evidence }` state. Accepted
  slots and storage versions never regress. Equal-slot conflicting observations
  are rejected, and a block wins at an equal slot. Failure or expiry does not
  erase a floor. Restoring older storage requires coordinated operator
  recovery; the package exposes no automatic recovery.

The registry is loaded once per configured context. The package does not poll,
subscribe, or schedule retries.

Failures are `XstockReadError` with a `reason`: `unavailable`, `invalid`,
`expired`, `not-found`, `activation-pending`, `binding-changed`,
`network-mismatch`, or `persistence-required`.

### Provenance

The protocol v1 schemas and producer fixtures are pinned to Wallet Services
`df70186f`. Evidence ordering, storage version checks, and the freshness policy
are adapted from shield-core branch `feat/new-xstock-multiplier-impl` at commit
`9fac1281216561ad68a77376abdb2192903130e6`.
