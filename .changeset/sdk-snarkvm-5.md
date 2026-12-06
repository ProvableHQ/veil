---
"@provablehq/veil-aleo-sdk": patch
"@provablehq/veil-aleo-devnode": patch
---

Update `@provablehq/sdk` and its WASM dependency to 0.13.2, which uses snarkVM
5.0.0 and adds consensus version V23. The devnode consensus-heights defaults
gain a 23rd entry to match, and the tested `@provablehq/aleo-devnode` release
moves to 0.5.0.
