# @provablehq/aleo-bridge-sdk

## 0.18.0

### Minor Changes

- 136413c: Add HYPE, PAXG, TSLAx, SPYx, and QQQx Hyperlane routes with their admin-program Aleo owners, pinned deployment snapshots, ARC-22 privacy metadata, and checkpoint compatibility. Extend the runnable example for HyperEVM HYPE, Ethereum/Solana PAXG, and Solana xStocks.
- c3b32d1: Add `@provablehq/dex-utils`, a home for exchange- and issuer-specific Veil actions, with xStock multipliers and exact share conversion at `@provablehq/dex-utils/xstock`: `xstockActions`, `getXstockMultiplier`, `checkXstockMultiplier`, `formatXstockShares`, and `parseXstockShares`, backed by authoritative protocol v1 bindings and ordered multiplier observations. Existing transaction and decimal input units stay raw.

  Shield Swap reads a DEX token's multiplier by symbol, token id, or program with `getXstockShareMultiplier`, accepts `amountIn: { shares }` on `quote`, and re-checks the quote's multiplier in `swap({ quote })` before proving and before broadcast. The bridge accepts `amount: { shares }` on `quote`, carries `xstockShares` on plans and checkpoints, and re-checks in `execute` and before `resume` rebroadcasts a prepared transfer. Both take the authority as `xstock: { baseUrl, store }` configuration. The CLI adds `shares`, `swap --amount-shares`, and `balances --shares`, with SQLite evidence storage and legacy JSON migration; these require Node 22.13+, and raw-unit commands keep their existing runtime support.

  Core saves a prepared spend to the record-inventory journal after the caller's `transaction-prepared` checkpoint returns, so an interrupted checkpoint leaves nothing for recovery to rebroadcast.

### Patch Changes

- Updated dependencies [c3b32d1]
  - @provablehq/dex-utils@0.18.0
  - @provablehq/veil-core@0.18.0

## 0.17.2

### Patch Changes

- f105e0d: Update jitoSOL and NVDAx Aleo warp owners from the current on-chain app metadata. Reject saved outbound plans and prepared transactions with stale owner metadata while preserving unchanged routes.
  - @provablehq/veil-core@0.17.2

## 0.17.1

### Patch Changes

- 4c9b129: Register active jitoSOL Hyperlane routes in both directions between Solana and Aleo, with pinned SPL collateral and ARC-22 privacy metadata, on-chain pause checks, and recovery compatibility for existing registry snapshots.
- 5818825: Add NVDAx Hyperlane transfers between Solana and Aleo using reviewed Token-2022 collateral, 8-decimal amounts, ARC-22 privacy metadata, and on-chain pause checks. Extend the runnable example and retain recovery compatibility for existing jitoSOL and older checkpoints.
  - @provablehq/veil-core@0.17.1

## 0.17.0

### Patch Changes

- @provablehq/veil-core@0.17.0

## 0.16.2

### Patch Changes

- Add public ALEO ↔ BSC transfers through Verulink. The default registry
  declares both routes, pinned to the reviewed upstream deployment (BSC
  contracts, Aleo programs, domains, and token metadata). `quote` reads the
  bridge fee from contract state, `execute` submits the source transaction,
  and `complete` retrieves the attestor signatures, verifies quorum and
  membership against the current attestor set, and claims on the destination
  chain. Screening that redirects funds to holding is reported separately from
  delivery. Prepared Aleo transactions survive in the checkpoint for recovery,
  and an approval-only EVM checkpoint is never resubmitted automatically.
  Previously supported registry checkpoints still resume. Runnable examples
  cover a checkpointed Verulink round trip and bidirectional USDG transfers on
  Ethereum and Solana.
  - @provablehq/veil-core@0.16.2

## 0.16.1

### Patch Changes

- Updated dependencies [cad6081]
  - @provablehq/veil-core@0.16.1

## 0.16.0

### Minor Changes

- c62e8e2: Refuse to bridge over a paused route. Every active route in the registry now
  declares the on-chain pause flags it depends on: the `pause`, `paused`, or
  `pause__` mapping of each Aleo program in the route, the OpenZeppelin
  `paused()` view of the xReserve contract and CCTP MessageTransmitter, and the
  pausable hook and ISM the Ethereum Hyperlane Mailbox runs on dispatch to and
  delivery from Aleo. The new
  `getRouteStatus` action (also `client.getRouteStatus` and the
  `bridge_get_route_status` agent and MCP tool) reads them all and reports each
  flag's outcome. `quote` results carry `paused` and `routeStatus`, and `execute`,
  `resume`, and `complete` throw `BridgeRoutePausedError` (a `BridgeError`)
  naming the paused program or contract before touching a wallet. A flag that cannot be read never
  blocks, since the chain enforces the pause; `skipRouteStatus: true` skips the
  reads entirely. All additions are optional, so existing integrations keep
  compiling and behaving.

### Patch Changes

- @provablehq/veil-core@0.16.0

## 0.15.0

### Minor Changes

- 5c6a0b4: Support Shield-compatible xReserve private mints for local Aleo accounts. The
  SDK now reserves persistent counters, derives the scalar and BHP256 address
  commitment locally, checkpoints only the public commitment, and retrieves the
  scalar from its identity store when submitting `private_mint`.

  A quoted plan carries its reserved commitment under `plan.circle`, so
  `execute({ plan: quote.plan })` deposits against the quoted identity instead of
  reserving a second one, and rejects a conflicting commitment, wallet
  preparation, or legacy nonce.

  Group every Circle-specific option under a `circle` key: the identity store,
  reserved commitment, wallet preparation, nonce input, and legacy secret nonce
  for xReserve private mints, and the manual-mint and approval-replacement
  overrides for CCTP. The bridge client takes the identity store as
  `circle.privateMintIdentities` and supplies it to quote, execute, and complete.
  The flat `privateMintSecretNonce` and `cctp` call options are deprecated and
  still accepted; a field supplied in both forms with different values is
  rejected.

  The Node identity store atomically replaces files with `0600` permissions and
  locks reservations across processes sharing the same path. A regular file left
  at the lock path fails the reservation immediately with its cause instead of
  waiting out the lock deadline.

  Align new nonce derivations with shield-core cc29a60's mainnet/testnet domain
  separation, release temporary WASM handles, and persist allocation watermarks
  before derivation so failed reservations cannot recycle counters. Back up the
  Node identity file and its `.counter` companion together. Existing identities
  continue to complete with their originally stored scalars.

  Support wallet-prepared private mints without the application patch from AMM
  PR #920. Quote, execute, and resume accept `walletPreparedDeposit`; completion
  accepts the matching `privateMintNonceInput` derived request while the wallet
  retains the scalar. Validate the reviewed wrapper, canonical hook, attested
  commitment, recipient, and nonce-source exclusivity before submission, and
  preserve the original hook when an approval confirms after a timeout.

  Require an explicit shared identity store for automatic local derivation in
  standalone actions, rather than discarding the only scalar in a temporary store.
  Client-bound actions retain their configured default. Publish initialized locks
  with unique owner files and reclaim only a confirmed dead owner's file, so
  concurrent stale-lock recovery cannot delete a replacement live lock. Foreign
  and unrecognized owners fail closed and require operator verification.

  Validate quoted store-managed identities before source approval or deposit
  submission. Reject absent identities and recipient mismatches before funds
  move. Retain external commitment provenance on quoted plans so a configured
  store, implicit or explicit, never claims a caller-managed nonce: a
  caller-supplied commitment executes without a matching store entry, while a
  stored identity for it must still name the plan's recipient. Lock timeout
  errors identify the last observed process and host without claiming that the
  observation still represents the current owner.

### Patch Changes

- @provablehq/veil-core@0.15.0

## 0.14.0

### Patch Changes

- afc5601: Correct BAT, USDG, and ZEC warp-route owners after ownership rotation, restoring
  all five outbound routes from Aleo to Ethereum and Solana.
- Updated dependencies [a978150]
  - @provablehq/veil-core@0.14.0

## 0.13.0

### Minor Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

### Patch Changes

- Updated dependencies [9a98a2f]
- Updated dependencies [1b3e5c0]
  - @provablehq/veil-core@0.13.0

## 0.13.0-rc.0

### Minor Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

### Patch Changes

- Updated dependencies [9a98a2f]
- Updated dependencies [1b3e5c0]
  - @provablehq/veil-core@0.13.0-rc.0

## 0.12.1

### Patch Changes

- @provablehq/veil-core@0.12.1

## 0.12.0

### Minor Changes

- 17a2631: Add Arc mainnet USDC-to-USDCx bridging using the current quote, execute, wait, resume, and complete lifecycle. Align example runners with network-loaded Aleo accounts, optional edge API-key authentication, and explicit preview/execution controls.

  Add native USDC CCTP V2 routes from Ethereum, Base, and Arbitrum to Arc, with Fast/Standard fees, forwarding, and checkpoint recovery. Exhaustive protocol and result switches must handle `cctp` and `evm-cctp`. Add SDK-only Ethereum → Arc → Aleo and Arc → Aleo mainnet tests.

  Use Circle’s version-0 forwarding frame for new CCTP burns, verified with Ethereum-to-Arc mainnet delivery. Preserve recovery of already-submitted version-1 burns.

  Preserve saved pre-Arc plans and checkpoints for unchanged reviewed routes using pinned route fingerprints. Reject unknown versions and altered deployments. Document migration for the expanded protocol, quote, execution, destination-action, and quote-status unions.

  Add a preview-first, checkpointed Base/Arbitrum → Arc → Aleo → Arc → origin example with public USDCx, explicit per-leg execution, received-amount accounting, and documented provider delivery observation limits.

  Harden CCTP recovery with bounded destination-event discovery, stable terminal receipts, and explicit verified approval replacement with retained audit hashes. Normalize CCTP intent and validate route/chain domain agreement. Require explicit xReserve destination domains while preserving legacy Sepolia checkpoint recovery. Keep fee-ceiling defaults unchanged.

- Move to the snarkVM 4.11.0 toolchain: `@provablehq/sdk` 0.12.0, `@provablehq/aleo-devnode` 0.3.0, and Leo 4.4.5. The default devnode consensus-heights list now has twenty-two entries and activates every live consensus version at genesis, so a devnode runs V21 (Varuna V3) from its first block; the SDK builds every deployment and execution against the latest Varuna version, and a node still on an earlier version rejects them. `ConsensusVersion::V22` stays a placeholder pinned to `u32::MAX`. A caller who passes an explicit `CONSENSUS_VERSION_HEIGHTS` MUST pass twenty-two heights or the WASM transaction builder panics, and MUST activate V21 by the first block that carries a transaction.

  Peer ranges on `@provablehq/veil-core` and `@provablehq/veil-aleo-devnode` now start at 0.12.0.

- 8678f0e: Add active BAT, USDG, and ZEC Hyperlane Warp Routes, including classic SPL Token and Token-2022 collateral transfers between Solana and Aleo, reviewed Aleo withdrawal metadata, and ARC-22 privacy wrappers.

  Preserve the existing native Solana metadata and builder parameter types while adding named SPL and combined transfer metadata types.

- 559a3ce: Add optional Privy and Dynamic server-wallet helpers for EVM and Solana bridge clients, with remote signature validation, preserved Solana bridge signatures, and documented configuration examples.

### Patch Changes

- Updated dependencies
  - @provablehq/veil-core@0.12.0

## 0.11.1

### Patch Changes

- 3d329de: Ship runnable bridge examples and an agent guide with resolvable package paths.
- 3d329de: Require Provable SDK 0.11.11 and align devnode transaction building with its 21 consensus versions.
  - @provablehq/veil-core@0.11.1

## 0.11.0

The package now versions in lockstep with the `@provablehq/veil-*` packages
and `@provablehq/shield-swap-sdk`: it jumps from 0.1.1 to 0.11.0 to match
them, and every later release carries the same number across the whole set.
It remains a preview, and its API is still subject to breaking changes
between minor releases.

### Patch Changes

- @provablehq/veil-core@0.11.0

## 0.1.1

### Patch Changes

- Updated dependencies [caf4425]
  - @provablehq/veil-core@0.10.1

## 0.1.0

This is the first release on the bridge SDK's own version line. The package is
versioned independently of the `@provablehq/veil-*` packages from here on and
remains a preview: expect breaking changes between minor releases. It supersedes
the `0.8.0-rc.0` and `0.9.0-rc.1` prereleases, which tracked the Veil version
number.

### Minor Changes

- ca51d13: Replace flat executor and RPC configuration with registry-keyed EVM, Solana,
  and Aleo clients. Add browser-wallet, viem-client, and local-key adapters,
  live Solana fee and rent reads, and expiry-aware confirmation. Every client
  has a public client by default, while wallet actions require the optional
  wallet client explicitly in their signatures. Fund-moving actions expose optional
  compact, versioned checkpoint hooks. Local Aleo flows checkpoint fully proved
  transactions before source or destination broadcast; other wallet APIs
  checkpoint submitted identifiers. Checkpoints exclude private-mint secrets.
  The read-only `recover({ checkpoint })` action returns an explicit `wait`, `resume`,
  `complete`, `done`, or `failed` next step without resubmitting funds. Each bridge decorator action now has its own module,
  with protocol mechanics isolated behind internal helpers. Call builders compute
  wallet inputs without network access and remain standalone utilities rather
  than bridge client methods. Resuming a confirmed xReserve approval now fails
  before another wallet request when its allowance is no longer available.
  Registry discovery is available directly through `registry.getAssets` and
  `registry.getRoutes`.
  The protocol-neutral lifecycle is now `quote`, `execute`, `getStatus`, `wait`,
  `recover`, `resume`, and `complete`. `quote` selects structured source and
  destination assets with an optional `bridgeProtocol` constraint, returns the
  validated plan with live costs, and replaces the separate preparation action.
  `wait` accepts optional stopping statuses, replacing `waitForStatus`. Encoded
  route ids are outputs rather than caller input. Private inbound
  xReserve transfers expose an explicit destination-action state, and `complete`
  submits exactly one caller-authorized Aleo mint. Native Veil wallet clients pass
  directly to `createAleoClient`, while protocol-specific escape hatches remain
  exported under the `hyperlane` and `xreserve` namespaces.
  Quoting and execution dispatch from the prepared route, replacing chain- and
  protocol-specific client methods and the longer transfer-suffixed names.
  Add deterministic recovery journeys and independently gated, minimum-amount
  mainnet suites for xReserve and Hyperlane routes using local accounts.
  Include Solana rent in executable quotes, expose honest Aleo Hyperlane fee
  limits, enforce the xReserve withdrawal fee, and verify Aleo-origin delivery
  from configured destination clients. Hyperlane inbound waits now verify the
  message id against the destination Aleo Mailbox `deliveries` mapping instead
  of treating an explorer index as canonical. Solana submissions align blockhash
  reads and transaction preflight at confirmed commitment, and expiry checks use
  canonical blockhash validity instead of provider-reported block heights. Add proving lifecycle events to core and
  make delegated `writeContract` proving return an unbroadcast transaction for
  the configured Aleo transport to submit. Delegated FeeMaster payment now
  defaults to disabled and must be opted into explicitly.
  Export `DEFAULT_SOLANA_RPC_URL` for the official Solana mainnet endpoint.
  Rewrite every bridge example and the Solana deposit operator script around the
  structured route and recoverable lifecycle APIs, with application-owned optional
  checkpoint persistence and no imports from protocol-internal utilities.
  Use visible minimum transfer amounts and fixed execution defaults in the bridge
  examples, and document the complete lifecycle in a tutorial with runnable route
  commands and recovery guidance.
  Teach client construction, planning, quoting, execution, and recovery beside the
  corresponding example code. The Aleo-to-Ethereum xReserve example now stops at
  the supported source-confirmation boundary instead of attempting unsupported
  destination delivery polling.
  Rewrite bridge action documentation around the caller's cross-chain lifecycle,
  including when funds move, when wallet authorization is required, which calls
  contact networks or providers, and what recovery information applications own.
  Document helper side effects and annotate protocol encodings, authorization
  boundaries, irreversible submissions, provider handoffs, and retry-safe
  recovery behavior for maintainers and independent implementations.
  Revamp every bridge example comment around the caller-visible transfer outcome,
  custody changes, wallet boundaries, settlement authority, and safe recovery after
  an uncertain post-broadcast result. Provider-managed xReserve mint examples now
  stop at the attestation boundary instead of waiting for an unverifiable delivery.

### Patch Changes

- Updated dependencies [ca51d13]
  - @provablehq/veil-core@0.10.0

## 0.9.0-rc.1

### Minor Changes

- 2f473ac: Add injected-wallet execution for Ethereum Hyperlane (ETH/WBTC/USDT) and Circle xReserve (USDC↔USDCx) routes, including Circle attestation helpers and Aleo-side mint/burn actions.
- 734f108: Enable Aleo-origin Hyperlane withdrawals (ETH/WBTC/USDT/SOL): add `quoteAleoHyperlaneGasPayment` for the live interchain gas paymaster quote, accept `gasPaymentMicrocredits` in `transfer_remote` construction and execution, and activate the four reviewed return routes in the default registry.

### Patch Changes

- @provablehq/veil-core@0.9.0

## 0.4.5

### Patch Changes

- @provablehq/veil-core@0.8.0

## 0.4.4

### Patch Changes

- Updated dependencies [99defd6]
  - @provablehq/veil-core@0.7.1

## 0.4.3

### Patch Changes

- Updated dependencies [e93d7a3]
- Updated dependencies [4be5291]
  - @provablehq/veil-core@0.7.0

## 0.4.2

### Patch Changes

- Updated dependencies [387a580]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
- Updated dependencies [bc51d70]
  - @provablehq/veil-core@0.6.0

## 0.4.1

### Patch Changes

- @provablehq/veil-core@0.4.1
