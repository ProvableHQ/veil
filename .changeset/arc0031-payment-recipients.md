---
"@provablehq/veil-core": minor
"@provablehq/veil-aleo-sdk": minor
"@provablehq/veil-aleo-wallet-adapter": minor
"@provablehq/veil-aleo-react-hooks": minor
"@provablehq/aleo-bridge-sdk": patch
"@provablehq/shield-swap-sdk": patch
"@provablehq/shield-swap-cli": patch
---

Support ARC-0031 recipients through an optional SDK-independent client resolver.
Preserve structured payment instructions, enforce public delivery before wallet
or proving work, and recheck delivery before broadcast. Expose SDK validation in
the SDK binding and carry resolver configuration through adapters and React.
Refuse unsupported marked bridge recipients and private liquidity payouts.
