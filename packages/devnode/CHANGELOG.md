# @provablehq/veil-aleo-devnode

## 0.18.0

## 0.17.2

## 0.17.1

### Patch Changes

- Update `@provablehq/sdk` and its WASM dependency to 0.13.2, which uses snarkVM
  5.0.0 and adds consensus version V23. The devnode consensus-heights defaults
  gain a 23rd entry to match, and the tested `@provablehq/aleo-devnode` release
  moves to 0.5.0. An `aleo-devnode` binary older than 0.5.0 rejects the 23-entry
  list and exits at startup.

## 0.17.0

## 0.16.2

## 0.16.1

## 0.16.0

## 0.15.0

### Minor Changes

- b00f561: Move to the snarkVM 4.12.0 toolchain: `@provablehq/sdk` 0.13.0 and
  `@provablehq/aleo-devnode` 0.4.0. snarkVM 4.12 validates the devnode
  consensus-heights list — exactly one entry per consensus version, first height
  0, scheduled heights strictly increasing, and only a `u32::MAX` tail may
  repeat — and panics inside the WASM on a list that breaks it, which the
  previous all-at-genesis default did. The default list on both the SDK devnode
  client and the devnode launcher now equals snarkVM's built-in
  `TEST_CONSENSUS_VERSION_HEIGHTS` (`0,5,6,…,25`): V1 at genesis, V2–V22 one
  block apart. aleo-devnode auto-advances to height 25 at startup, so a ready
  node runs the latest consensus version (V22) before the first caller
  transaction. A caller who sets `CONSENSUS_VERSION_HEIGHTS` explicitly MUST pass
  twenty-two heights that satisfy the same rules.

## 0.14.0

## 0.13.0

## 0.13.0-rc.0

## 0.12.1

## 0.12.0

### Minor Changes

- Move to the snarkVM 4.11.0 toolchain: `@provablehq/sdk` 0.12.0, `@provablehq/aleo-devnode` 0.3.0, and Leo 4.4.5. The default devnode consensus-heights list now has twenty-two entries and activates every live consensus version at genesis, so a devnode runs V21 (Varuna V3) from its first block; the SDK builds every deployment and execution against the latest Varuna version, and a node still on an earlier version rejects them. `ConsensusVersion::V22` stays a placeholder pinned to `u32::MAX`. A caller who passes an explicit `CONSENSUS_VERSION_HEIGHTS` MUST pass twenty-two heights or the WASM transaction builder panics, and MUST activate V21 by the first block that carries a transaction.

  Peer ranges on `@provablehq/veil-core` and `@provablehq/veil-aleo-devnode` now start at 0.12.0.

## 0.11.1

### Patch Changes

- 3d329de: Align the default consensus schedule with aleo-devnode 0.2.6 and Provable SDK 0.11.11, activating all 21 supported versions.

## 0.11.0

## 0.10.1

## 0.10.0

## 0.9.0

## 0.8.0

## 0.7.1

## 0.7.0

### Minor Changes

- cda4f20: Bump `@provablehq/sdk` to `^0.11.6`.

  0.11.6 adds a consensus version, so the devnode height lists grow from 17
  entries to 18. Both must match the SDK's count exactly and mirror each other —
  `DEVNODE_CONSENSUS_HEIGHTS` in `@provablehq/veil-aleo-sdk` and the
  `CONSENSUS_VERSION_HEIGHTS` default in `@provablehq/veil-aleo-devnode`. A short
  list panics with an opaque wasm `unreachable`.

  The `aleo-devnode` binary now comes from the `@provablehq/aleo-devnode` npm
  package rather than a GitHub release, so `pnpm install` provides it and the
  version is pinned in `package.json` like any other dependency. `startDevnode`
  still resolves it from `PATH` and still accepts `devnodePath`, so nothing
  changes for a consumer pointing at their own build.

## 0.6.0

### Patch Changes

- Updated dependencies [387a580]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
  - @provablehq/veil-core@0.6.0

## 0.5.0

### Minor Changes

- Version alignment with the 0.5.0 release of the fixed Veil package group
  (agent skills + DEX API auth in `@provablehq/shield-swap-sdk`, FeeMaster
  fee payment in `@provablehq/veil-aleo-sdk`).

## 0.4.1

### Patch Changes

- @provablehq/veil-core@0.4.1
