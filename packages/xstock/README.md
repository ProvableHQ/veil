# @provablehq/veil-xstock

Converts xStock display shares at explicit application boundaries. Bridge and
Shield Swap re-export this package; neither depends on the other.

The implementation references shield-core branch `feat/new-xstock-multiplier-impl`
at commit `9fac1281216561ad68a77376abdb2192903130e6`. Protocol v1 schemas and producer
fixtures are pinned to Wallet Services `df70186f`, matching that branch. Evidence
ordering, storage version checks, and final freshness policy are adapted from
that implementation. No token identity is learned from symbols or DEX discovery.

| Quantity | Unit |
| --- | --- |
| Records, bridge transfers, AMM execution, fees, slippage bounds | Raw atomic units |
| Existing bridge decimal amounts and DEX route API amounts | Raw token units (`atomic / 10^decimals`) |
| Explicit xStock UI amount | Shares (`atomic / 10^decimals * current`) |

Share input divides by the exact decimal factor and rounds down to atomic units.
No conversion passes through JavaScript `Number`. MAX and raw-unit inputs keep the
exact atomic spend fixed; display their shares with `formatXstockShares` instead
of converting a rounded displayed balance back to atomic units. Prices used for
share valuation must be per displayed share so the factor applies once.

```ts
import { XstockClient, formatXstockShares } from '@provablehq/veil-xstock'

const xstocks = new XstockClient({ baseUrl: walletServicesUrl, store })
const intent = await xstocks.prepare({
  network: 'mainnet', tokenKey: 'shield_arc22_nvdax.aleo/0',
  shares: '1', spendableAtomic,
})
// Review intent.shares and intent.atomicAmount. Build quotes with atomicAmount.
const checked = await xstocks.revalidate(intent, latestSpendableAtomic)
if (checked.status !== 'ready') {
  // Rebuild affected quotes and inputs, obtain review, and revalidate again.
  throw new Error('Share amount changed; review the refreshed intent')
}
// Immediately authorize the reviewed raw transaction; revalidate after further waits.
const display = await xstocks.display('shield_arc22_nvdax.aleo/0', 'mainnet')
console.log(formatXstockShares(rawBalance, display))
```

`XstockClient` uses the explicitly configured trusted Wallet Services authority:
`/common/xstocks/registry`, `/observations`, and `/observation`. The registry binds
Aleo network, canonical program/token index, eight decimals, and Solana source mint.
A missing binding does not establish that a token is ordinary. Missing or invalid
evidence never means factor one. Observations expire at their deadline or pending
activation; pending values never activate locally. Share preparation requires fresh
observations at most thirty seconds old and rejects all pending updates because
these transaction APIs provide no execution-enforced timestamp expiry.

`prepare` and `revalidate` require a shared durable `XstockEvidenceStore`:

- Key by `xstockSourceKey(source)`, which includes source network and mint, across
  aliases and signing accounts. Never clear evidence on logout.
- `read(source)` returns authoritative state; a missing source is
  `emptyXstockEvidenceState()`.
- `update(source, reducer)` atomically reads the latest state, runs the synchronous
  reducer, commits its result, and resolves only after commit. A rejected update
  leaves state unchanged. Retry only inside the storage transaction; commit only
  the final reducer result.
- Persist the complete `{ generation, revision, evidence }` state. Accepted slots
  and storage versions must never regress. Equal-slot conflicting observations are
  rejected; a block wins at an equal slot. Failure or expiry cannot erase floors.
  Restoring older storage requires coordinated operator recovery, not an automatic
  retry or a cache reset. This package exposes no automatic recovery operation.

Without a store, `display` uses memory only and signing preparation fails. Metadata
and pure conversions do not sign, prove, intercept raw transactions, or guarantee
the factor at execution time. Revalidation is a host responsibility at authorization
and after further waits. Wallet hosts enforce this before wallet signing. Local
Shield Swap calls can use the awaited `onProgress` `transaction-prepared` checkpoint
to revalidate after proving and before broadcasting.

## Bridge share preparation

```ts
import { prepareShareTransfer } from '@provablehq/aleo-bridge-sdk'

const { plan, intent } = await prepareShareTransfer(registry, {
  xstocks, tokenKey: 'shield_arc22_nvdax.aleo/0', shares: '1', spendableAtomic,
  transfer: {
    source: { chain: 'solana', asset: 'nvdax' },
    destination: { chain: 'aleo', asset: 'nvdax' }, recipient,
  },
})
// plan.amountIn is raw token units; quote and execute keep their existing units.
// Revalidate intent before authorization; rebuild the plan and quote on changes.
```

Both bridge representations must match the registry binding and source mint.
A transfer arriving later can display a different share quantity while delivering
the same raw amount. Shielding and unshielding also keep atomic amounts unchanged;
convert explicit shares first and pass raw token units to those actions.

Registry loading is coalesced once per reader instance. The reader does not poll,
subscribe, schedule retries, refresh accepted registries, or perform evidence recovery.
Create another reader to load an updated registry while keeping the same durable
source store. Generation checks still reject a review after externally coordinated
recovery; blocked and regressed evidence remains unusable.
