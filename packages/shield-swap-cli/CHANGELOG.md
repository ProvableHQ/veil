# @provablehq/shield-swap-cli

## 0.18.0

### Minor Changes

- c3b32d1: Add `@provablehq/dex-utils`, a home for exchange- and issuer-specific Veil actions, with xStock multipliers and exact share conversion at `@provablehq/dex-utils/xstock`: `xstockActions`, `getXstockMultiplier`, `checkXstockMultiplier`, `formatXstockShares`, and `parseXstockShares`, backed by authoritative protocol v1 bindings and ordered multiplier observations. Existing transaction and decimal input units stay raw.

  Shield Swap reads a DEX token's multiplier by symbol, token id, or program with `getXstockShareMultiplier`, accepts `amountIn: { shares }` on `quote`, and re-checks the quote's multiplier in `swap({ quote })` before proving and before broadcast. The bridge accepts `amount: { shares }` on `quote`, carries `xstockShares` on plans and checkpoints, and re-checks in `execute` and before `resume` rebroadcasts a prepared transfer. Both take the authority as `xstock: { baseUrl, store }` configuration. The CLI adds `shares`, `swap --amount-shares`, and `balances --shares`, with SQLite evidence storage and legacy JSON migration; these require Node 22.13+, and raw-unit commands keep their existing runtime support.

  Core saves a prepared spend to the record-inventory journal after the caller's `transaction-prepared` checkpoint returns, so an interrupted checkpoint leaves nothing for recovery to rebroadcast.

### Patch Changes

- Updated dependencies [c3b32d1]
  - @provablehq/shield-swap-sdk@0.18.0
  - @provablehq/veil-core@0.18.0
  - @provablehq/veil-aleo-sdk@0.18.0

## 0.17.2

### Patch Changes

- @provablehq/veil-core@0.17.2
- @provablehq/veil-aleo-sdk@0.17.2
- @provablehq/shield-swap-sdk@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies
  - @provablehq/veil-aleo-sdk@0.17.1
  - @provablehq/shield-swap-sdk@0.17.1
  - @provablehq/veil-core@0.17.1

## 0.17.0

### Minor Changes

- 5cddf07: Store and find the `shield-swap` account through the account keystore of
  `@provablehq/veil-aleo-sdk/node`, instead of keeping the private key in
  `state.json`.

  Every command that signs now resolves the key in one order: `ALEO_PRIVATE_KEY`,
  `ALEO_PRIVATE_KEY_FILE` (with `SHIELD_SWAP_PRIVATE_KEY` and
  `SHIELD_SWAP_PRIVATE_KEY_FILE` as aliases), the account file at
  `~/.aleo/accounts/<name>.json`, then a key still held by an existing
  `state.json`. The resolved key must derive the address recorded in `state.json`.
  The account name comes from `--name`, then `ALEO_ACCOUNT`, then the name
  recorded in `state.json`, then `default`.

  New command `shield-swap account <create|import|show|protect|export|migrate>`
  manages the account file: plaintext, encrypted, macOS Keychain or address-only
  storage, import from a key file, the key variables, a recovery phrase or a
  hidden prompt, and `migrate` to move a key out of an existing `state.json`. It
  exits 0 when done, 1 on failure, 2 when a person is needed and 64 on a usage
  error, and prints `{"name","address","storage","path"}` or
  `{"error":{"code","message"}}` with `--json`.

  `setup --new` now stores the generated account in the account file,
  `setup --private-key-file` imports into it, and `setup` accepts `--name`.
  `loadSession` and `ensureKeyMaterial` from `@provablehq/shield-swap-cli/session`
  accept a `name` option, and `ShieldSwapState` gains `account`. `inventory`
  still takes its key from the variable named by `privateKeyEnv` when that
  variable is set, and otherwise uses the same lookup.

  Changed behaviour:

  - New `state.json` files hold `address` and `account` and no `privateKey`. An
    existing `state.json` with a `privateKey` keeps working and prints one line
    pointing at `shield-swap account migrate`. An earlier version of the command
    reports no session for a state file written by this one.
  - A key supplied through the environment is used for the run and is no longer
    copied to disk. A setup that relied on the copy needs the variable on every
    run, or `shield-swap account import` once.
  - The key variable now takes precedence over the key file variable, and a
    variable that is set but empty, or two variables holding different keys, stop
    the command.
  - `saveState` creates its temporary file at mode 0600 instead of tightening it
    after the write.

- df04833: Add exact-amount, exact-liquidity, and amount-driven rebalance helpers and matching planners. Extend rebalancePosition with token caps, minimums, fixed funding and refunds, and execution-time liquidity sizing while preserving existing exact-quote calls. Add the rebalance CLI command with plan-only defaults.

  Preserve submission of complete rebalance plans merged with their original funding-budget parameters, including through the exact-amount helper. Keep the general executor's explicit liquidity target precedence over funding budgets.

- d375343: Add `shield-swap version` with `--version` and `-v` aliases, plus `shield-swap update` for global npm installations. Support read-only update checks and JSON output, and provide manual update guidance for project installs and source checkouts.

### Patch Changes

- Updated dependencies [f8a86d8]
- Updated dependencies [df04833]
- Updated dependencies [a26030e]
  - @provablehq/veil-aleo-sdk@0.17.0
  - @provablehq/shield-swap-sdk@0.17.0
  - @provablehq/veil-core@0.17.0

## 0.16.2

### Patch Changes

- @provablehq/veil-core@0.16.2
- @provablehq/veil-aleo-sdk@0.16.2
- @provablehq/shield-swap-sdk@0.16.2

## 0.16.1

### Patch Changes

- cad6081: Add a `floor` inventory distribution and make it the default. A floor treats
  the target record count as a minimum: the planner counts only records at or
  above `minRecordAmount`, leaves surplus records and sub-minimum dust alone,
  splits the largest record for any shortfall, and never joins. When no set of
  splits can reach the floor it throws before planning rather than
  consolidating.

  **Default change.** An `InventoryTarget` without `distribution` used to mean
  `preserve`, an exact count reached by joining surplus or splitting; it now
  means `floor`. A plan for `{ records: 1 }` with no distribution therefore
  plans nothing when any record meets the minimum. Pass
  `distribution: 'preserve'` to keep the exact-count behaviour, as `autoJoin`
  now does internally; `preserve` and `balanced` themselves are unchanged. The
  Shield Swap CLI inventory policy accepts `"distribution": "floor"` and
  defaults to it.

- Updated dependencies [cad6081]
  - @provablehq/veil-core@0.16.1
  - @provablehq/shield-swap-sdk@0.16.1
  - @provablehq/veil-aleo-sdk@0.16.1

## 0.16.0

### Patch Changes

- @provablehq/veil-core@0.16.0
- @provablehq/veil-aleo-sdk@0.16.0
- @provablehq/shield-swap-sdk@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [b00f561]
  - @provablehq/veil-aleo-sdk@0.15.0
  - @provablehq/shield-swap-sdk@0.15.0
  - @provablehq/veil-core@0.15.0

## 0.14.0

### Minor Changes

- a978150: Add scanner-backed ARC20, ARC22, and native credits inventory actions, shared record reservations, and Shield Swap inventory wrappers. Add shield-swap inventory commands with bounded maintenance policies and a CLI-only SQLite recovery journal exported from @provablehq/shield-swap-cli/storage. SDK packages retain their existing runtime requirements.

  Allow inventory assets to specify only a program, with optional record-name and amount-field overrides. Resolve amount before microcredits for custom records and use the deployed unsigned integer width.

  Prefer available batch join helpers for more than two records: up to 16 credits or dedicated stablecoin records, and 15 dynamic ARC records. Validate helper interfaces, capture them in plans, and match their confirmed outputs before dependent steps. Explicit dynamic routers remain supported; tokenJoin: false selects native pairwise joins. Reservations and recovery remain off unless recordManagement.enabled is true.

  Support private fees on managed local-account writes. Prefer an eligible supplied fee record, otherwise reserve a sufficient unreserved credits record alongside the execution inputs. Pass that record through local, delegated, and devnode proving, verify it before broadcast, and retain charged private fee records after rejected executions.

  Retry automatic local Shield Swap record selection on pre-proving reservation conflicts. Keep swap terms fixed, bound retries to one scan, and preserve explicit inputs and execution errors. Export RecordReservationConflictError for input acquisition failures.

  Record per-entry rebroadcast attempts and errors without releasing uncertain inputs or preventing later entries from being reconciled. Show recovery diagnostics in CLI status and waiting results. Reject unsupported wallet fee ceilings before scanning nonempty inventory plans while allowing no-op plans.

### Patch Changes

- Updated dependencies [a978150]
  - @provablehq/veil-core@0.14.0
  - @provablehq/veil-aleo-sdk@0.14.0
  - @provablehq/shield-swap-sdk@0.14.0

## 0.13.0

### Patch Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- Updated dependencies [9a98a2f]
- Updated dependencies [1b3e5c0]
- Updated dependencies [9a0e6eb]
  - @provablehq/veil-aleo-sdk@0.13.0
  - @provablehq/shield-swap-sdk@0.13.0

## 0.13.0-rc.0

### Patch Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- Updated dependencies [9a98a2f]
- Updated dependencies [1b3e5c0]
- Updated dependencies [9a0e6eb]
  - @provablehq/veil-aleo-sdk@0.13.0-rc.0
  - @provablehq/shield-swap-sdk@0.13.0-rc.0

## 0.12.1

### Patch Changes

- 50ac53b: Add `shield-swap redeem --code <code>` to redeem a referral code, or `--generate` to get or create the saved account's shareable code. Preview by default, pass `--execute` to redeem or generate, and use `--network` and `--json` for network selection and machine-readable output.

  Expose all non-admin application API endpoints as typed SDK actions and agent/MCP tools, including personal referral codes, referral attribution, analytics, discovery, compliance, price history, and wallet-session management. Add cookie-aware session refresh and explicit logout/revocation, keep admin-only operations excluded, and refresh the generated API types from the deployed specification.

- Updated dependencies [50ac53b]
  - @provablehq/shield-swap-sdk@0.12.1
  - @provablehq/veil-aleo-sdk@0.12.1

## 0.12.0

### Minor Changes

- Move to the snarkVM 4.11.0 toolchain: `@provablehq/sdk` 0.12.0, `@provablehq/aleo-devnode` 0.3.0, and Leo 4.4.5. The default devnode consensus-heights list now has twenty-two entries and activates every live consensus version at genesis, so a devnode runs V21 (Varuna V3) from its first block; the SDK builds every deployment and execution against the latest Varuna version, and a node still on an earlier version rejects them. `ConsensusVersion::V22` stays a placeholder pinned to `u32::MAX`. A caller who passes an explicit `CONSENSUS_VERSION_HEIGHTS` MUST pass twenty-two heights or the WASM transaction builder panics, and MUST activate V21 by the first block that carries a transaction.

  Peer ranges on `@provablehq/veil-core` and `@provablehq/veil-aleo-devnode` now start at 0.12.0.

### Patch Changes

- Updated dependencies
  - @provablehq/veil-aleo-sdk@0.12.0
  - @provablehq/shield-swap-sdk@0.12.0

## 0.11.1

### Patch Changes

- 3d329de: Resolve claim program imports automatically from on-chain output tokens and simplify examples and agent tooling.
- 3d329de: Add `quote` and `swap({ quote })` for API-estimated single- and multi-hop swaps. Preserve the exact quoted minimum output, validate route/network/freshness, and expose the handoff through agent/MCP tools and the CLI. Keep existing manual swap and `planSwap` calls compatible.

  Make the existing `client.api.confirmAirdrop` also wait for the faucet transaction records when the outer client has a record scanner; retain job-only confirmation without one.

  Accept decimal-string quote inputs in token units, resolving decimals inside quote while retaining bigint raw-unit inputs. The agent/MCP quote tool accepts decimal token amounts and returns raw integer-string quote amounts.

- Updated dependencies [3d329de]
- Updated dependencies [3d329de]
- Updated dependencies [3d329de]
- Updated dependencies [3d329de]
- Updated dependencies [3d329de]
- Updated dependencies [3d329de]
  - @provablehq/shield-swap-sdk@0.11.1
  - @provablehq/veil-aleo-sdk@0.11.1

## 0.11.0

### Patch Changes

- 8b97f14: `createAleoClient` now builds a working client from a private key alone. `networkUrl` is optional and defaults to the new `DEFAULT_NETWORK_URL` (`https://edge.provable.com/api/v2`), matching the existing edge defaults for `proverUrl` and the scanner. `records` defaults to `aleo.createRemoteScanner()` against the hosted scanner instead of leaving `requestRecords` unwired. `useFeeMaster` defaults to `true`, so the delegated prover pays fees for an account holding no public credits; pass `useFeeMaster: false` when the account funds its own fees. The shield-swap CLI drops its legacy Provable API credential wiring (`--consumer-id`, `--api-key`, `ALEO_CONSUMER_ID`, `ALEO_DPS_API_KEY`, and the `provable-credentials.json` file): the gateway needs none, and `setup` removes a legacy pair it finds in an old state file.
- Updated dependencies [8b97f14]
- Updated dependencies [43cd709]
- Updated dependencies [8b97f14]
- Updated dependencies [8b97f14]
  - @provablehq/veil-aleo-sdk@0.11.0
  - @provablehq/shield-swap-sdk@0.11.0

## 0.10.1

### Patch Changes

- caf4425: Default every hosted endpoint to the `edge.provable.com/api` gateway: the delegated prover, the record scanner, the React hook's node URL, and the shield-swap CLI's network URL. The gateway is unauthenticated and needs no consumer or JWT, so a client built from a private key and a network URL proves and scans out of the box; a provisioned key still goes through `auth`. The legacy JWT model stays supported for a caller who points the client at a legacy gateway: with `proverUrl` or the scanner `url` on `https://api.provable.com/...` and a `consumerId` + `apiKey` pair (or a `credentialStore`), a session mints at that gateway's `/jwts` and injects the token. On the default gateway the pair is carried and nothing mints. Consumer registration is retired: `registerProvableApi` is a no-op that resolves `undefined`, `username` is ignored, and a client without a pair never registers one. `authenticateProvableApi` no longer throws on a keyed or credential-less client; it resolves with `registered: false` and, without a pair, no `credentials` and no `expiration`. Bumps `@provablehq/sdk` to 0.11.10, which makes the same default change in the underlying SDK.
- Updated dependencies
- Updated dependencies [caf4425]
  - @provablehq/shield-swap-sdk@0.10.1
  - @provablehq/veil-aleo-sdk@0.10.1

## 0.10.0

### Patch Changes

- 52c63b2: Remove `ApiClient` methods for DEX API routes the server retired: the invite-code
  access routes (`getAccessStatus`, `redeemAccessCode`, `listAccessCodes`,
  `generateAccessCodes`), swap history (`getSwaps`, `getSwap`), the position, token,
  and tick-spacing detail routes (`getPosition`, `getToken`, `getTickSpacings`),
  token registration (`registerToken`), the trading schema routes
  (`getTradingSchemas`, `getTradingSchema`), and public balances
  (`getPublicBalances`, whose `/balances` route was removed earlier).

  Public balances are now read from chain. The new `getPublicBalances` action (also
  `client.getPublicBalances` and the `shield_swap_get_public_balances` agent tool,
  which moves from the API tool set to the chain tool set) reads each AMM token
  program's `balances` mapping for an address and returns raw base units keyed by
  program. `getBalances` composes it with record-derived private balances and no
  longer needs a DEX API credential — only the public token registry.

  Access now goes through the referral endpoints: `getReferralStatus()` reports the
  gate and `redeemReferralCode()` unlocks it. The `shield_swap_get_access_status`
  and `shield_swap_redeem_access_code` agent tools keep their names and are backed
  by those methods. Read a position's live state with the chain-direct `getPosition`
  action, resolve a token from `getTokens()`, take tick spacings from `getFeeTiers()`,
  and recover a wallet-path swap's blinded address from `getSwapOutput().recipient`.

  The `shield-swap setup` command redeems invite codes through the referral endpoint.

- Updated dependencies [ca51d13]
- Updated dependencies [ca51d13]
- Updated dependencies [52c63b2]
  - @provablehq/veil-aleo-sdk@0.10.0
  - @provablehq/shield-swap-sdk@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7ae571a]
  - @provablehq/shield-swap-sdk@0.9.0
  - @provablehq/veil-aleo-sdk@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [cbb80ef]
  - @provablehq/shield-swap-sdk@0.8.0
  - @provablehq/veil-aleo-sdk@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies
- Updated dependencies [99defd6]
  - @provablehq/veil-aleo-sdk@0.7.1
  - @provablehq/shield-swap-sdk@0.7.1

## 0.7.0

### Minor Changes

- cda4f20: Move the trader scripts out of `@provablehq/shield-swap-sdk` and into a new
  `@provablehq/shield-swap-cli` package, which installs a `shield-swap` binary.

  The scripts previously shipped as raw TypeScript under `skills/scripts/` and ran
  with `npx tsx` from inside `node_modules`. They are now subcommands —
  `shield-swap setup`, `pools`, `balances`, `positions`, `swap`, `swap-concurrent`,
  `history`, `mint`, `liquidity`, `collect`, `liquidity-e2e` — compiled and
  typechecked like the rest of the workspace. `swap-history` is now `history`; every
  other name is unchanged, as are all flags and the `--execute` and `--json`
  contracts.

  The CLI is a separate install so a project that only needs the client does not
  pull it in: `@provablehq/shield-swap-sdk` no longer ships `skills/scripts/`, and
  its tarball carries only `dist` and the runbook markdown.

  Migrating: install `@provablehq/shield-swap-cli` and replace
  `npx tsx node_modules/@provablehq/shield-swap-sdk/skills/scripts/<name>.ts` with
  `shield-swap <name>` (`npx shield-swap <name>` for a project-local install), and
  import the session helpers from `@provablehq/shield-swap-cli/session` rather than by
  path. Invoke the binary rather than the package: `npx @provablehq/shield-swap-cli`
  resolves against the registry, so the version can change between two commands and
  it needs a network.

### Patch Changes

- Updated dependencies [c2124ee]
- Updated dependencies [cda4f20]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
- Updated dependencies [cda4f20]
- Updated dependencies [4be5291]
- Updated dependencies [cda4f20]
- Updated dependencies [cda4f20]
- Updated dependencies [cda4f20]
- Updated dependencies [4be5291]
- Updated dependencies [cda4f20]
- Updated dependencies [cda4f20]
- Updated dependencies [c2124ee]
- Updated dependencies [e93d7a3]
- Updated dependencies [e93d7a3]
  - @provablehq/shield-swap-sdk@0.7.0
  - @provablehq/veil-aleo-sdk@0.7.0
