# @provablehq/veil-aleo-wallet-adapter

## 0.18.0

## 0.17.2

## 0.17.1

## 0.17.0

### Patch Changes

- fa90fb9: Update the wallet adapters to core 1.3.1, React 1.5.1, Shield 1.6.0, and
  Leo/Puzzle/Fox 1.1.5. Align their companion packages with `@provablehq/aleo-types`
  1.3.0 and `@provablehq/aleo-wallet-standard` 1.6.0.

## 0.16.2

## 0.16.1

## 0.16.0

## 0.15.0

### Minor Changes

- b00f561: Move to the current aleo-dev-toolkit adapter releases:
  `@provablehq/aleo-wallet-adapter-core` 1.2.0, `-react` 1.4.0, `-shield` 1.4.0,
  and `-leo`, `-puzzle`, `-fox` 1.1.3, with their companions
  `@provablehq/aleo-types` 1.2.0 and `@provablehq/aleo-wallet-standard` 1.5.0.

## 0.14.0

## 0.13.0

### Minor Changes

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

## 0.13.0-rc.0

### Minor Changes

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

## 0.12.1

## 0.12.0

### Minor Changes

- Move to the snarkVM 4.11.0 toolchain: `@provablehq/sdk` 0.12.0, `@provablehq/aleo-devnode` 0.3.0, and Leo 4.4.5. The default devnode consensus-heights list now has twenty-two entries and activates every live consensus version at genesis, so a devnode runs V21 (Varuna V3) from its first block; the SDK builds every deployment and execution against the latest Varuna version, and a node still on an earlier version rejects them. `ConsensusVersion::V22` stays a placeholder pinned to `u32::MAX`. A caller who passes an explicit `CONSENSUS_VERSION_HEIGHTS` MUST pass twenty-two heights or the WASM transaction builder panics, and MUST activate V21 by the first block that carries a transaction.

  Peer ranges on `@provablehq/veil-core` and `@provablehq/veil-aleo-devnode` now start at 0.12.0.

  The wallet adapter dependencies move from the deprecated `@provablehq/aleo-wallet-adaptor-*` packages to their renamed successors `@provablehq/aleo-wallet-adapter-*` (core 1.1.1, react 1.3.0, shield 1.2.1, leo/puzzle/fox 1.1.1). Exported symbol names are unchanged; a consumer MUST replace every `aleo-wallet-adaptor-` import and dependency with `aleo-wallet-adapter-` in the same change, because a provider from one package name cannot supply context to hooks from the other. The optional peer on `@provablehq/veil-aleo-wallet-adapter` is now `@provablehq/aleo-wallet-adapter-core`. The renamed react adapter accepts React 19 as a peer.

## 0.11.1

## 0.11.0

## 0.10.1

### Patch Changes

- caf4425: Default every hosted endpoint to the `edge.provable.com/api` gateway: the delegated prover, the record scanner, the React hook's node URL, and the shield-swap CLI's network URL. The gateway is unauthenticated and needs no consumer or JWT, so a client built from a private key and a network URL proves and scans out of the box; a provisioned key still goes through `auth`. The legacy JWT model stays supported for a caller who points the client at a legacy gateway: with `proverUrl` or the scanner `url` on `https://api.provable.com/...` and a `consumerId` + `apiKey` pair (or a `credentialStore`), a session mints at that gateway's `/jwts` and injects the token. On the default gateway the pair is carried and nothing mints. Consumer registration is retired: `registerProvableApi` is a no-op that resolves `undefined`, `username` is ignored, and a client without a pair never registers one. `authenticateProvableApi` no longer throws on a keyed or credential-less client; it resolves with `registered: false` and, without a pair, no `credentials` and no `expiration`. Bumps `@provablehq/sdk` to 0.11.10, which makes the same default change in the underlying SDK.

## 0.10.0

## 0.9.0

## 0.8.0

## 0.7.1

## 0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [387a580]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
  - @provablehq/veil-core@0.6.0

## 0.5.0

### Minor Changes

- Internal peer ranges widened from `workspace:*` to `workspace:^`.
- Version alignment with the 0.5.0 release of the fixed Veil package group
  (agent skills + DEX API auth in `@provablehq/shield-swap-sdk`, FeeMaster
  fee payment in `@provablehq/veil-aleo-sdk`).

## 0.4.1

### Patch Changes

- @provablehq/veil-core@0.4.1
