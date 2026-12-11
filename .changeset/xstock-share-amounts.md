---
"@provablehq/dex-utils": minor
"@provablehq/aleo-bridge-sdk": minor
"@provablehq/shield-swap-sdk": minor
"@provablehq/shield-swap-cli": minor
"@provablehq/veil-core": patch
---

Add `@provablehq/dex-utils`, a home for exchange- and issuer-specific Veil actions, with xStock multipliers and exact share conversion at `@provablehq/dex-utils/xstock`: `xstockActions`, `getXstockMultiplier`, `checkXstockMultiplier`, `formatXstockShares`, and `parseXstockShares`, backed by authoritative protocol v1 bindings and ordered multiplier observations. Existing transaction and decimal input units stay raw.

Shield Swap reads a DEX token's multiplier by symbol, token id, or program with `getTokenXstockMultiplier`, accepts `amountIn: { shares }` on `quote`, and re-checks the quote's multiplier in `swap({ quote })` before proving and before broadcast. The bridge accepts `amount: { shares }` on `quote`, carries `xstockShares` on plans and checkpoints, and re-checks in `execute` and before `resume` rebroadcasts a prepared transfer. Both take the authority as `xstock: { baseUrl, store }` configuration. The CLI adds `shares`, `swap --amount-shares`, and `balances --shares`, with SQLite evidence storage and legacy JSON migration; these require Node 22.13+, and raw-unit commands keep their existing runtime support.

Core saves a prepared spend to the record-inventory journal after the caller's `transaction-prepared` checkpoint returns, so an interrupted checkpoint leaves nothing for recovery to rebroadcast.
