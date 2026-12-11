---
"@provablehq/veil-xstock": minor
"@provablehq/aleo-bridge-sdk": minor
"@provablehq/shield-swap-sdk": minor
"@provablehq/shield-swap-cli": minor
---

Add explicit xStock share conversion using authoritative protocol v1 bindings and ordered multiplier observations. Keep existing transaction and decimal input units raw. Add bridge share preparation, share-based DEX quotes, and CLI share input/display with revalidation before proving and broadcast.

Reject network or API-origin changes during share quotes, centralize DEX token binding checks, and use SQLite transactions for CLI evidence with legacy JSON migration. Explicit CLI share commands require Node 22.13+; raw-unit commands and portable SDK helpers retain their existing runtime support.
