# @provablehq/veil-core

## 0.18.0

### Patch Changes

- c3b32d1: Add `@provablehq/dex-utils`, a home for exchange- and issuer-specific Veil actions, with xStock multipliers and exact share conversion at `@provablehq/dex-utils/xstock`: `xstockActions`, `getXstockMultiplier`, `checkXstockMultiplier`, `formatXstockShares`, and `parseXstockShares`, backed by authoritative protocol v1 bindings and ordered multiplier observations. Existing transaction and decimal input units stay raw.

  Shield Swap reads a DEX token's multiplier by symbol, token id, or program with `getXstockShareMultiplier`, accepts `amountIn: { shares }` on `quote`, and re-checks the quote's multiplier in `swap({ quote })` before proving and before broadcast. The bridge accepts `amount: { shares }` on `quote`, carries `xstockShares` on plans and checkpoints, and re-checks in `execute` and before `resume` rebroadcasts a prepared transfer. Both take the authority as `xstock: { baseUrl, store }` configuration. The CLI adds `shares`, `swap --amount-shares`, and `balances --shares`, with SQLite evidence storage and legacy JSON migration; these require Node 22.13+, and raw-unit commands keep their existing runtime support.

  Core saves a prepared spend to the record-inventory journal after the caller's `transaction-prepared` checkpoint returns, so an interrupted checkpoint leaves nothing for recovery to rebroadcast.

## 0.17.2

## 0.17.1

## 0.17.0

## 0.16.2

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

## 0.16.0

## 0.15.0

## 0.14.0

### Minor Changes

- a978150: Add scanner-backed ARC20, ARC22, and native credits inventory actions, shared record reservations, and Shield Swap inventory wrappers. Add shield-swap inventory commands with bounded maintenance policies and a CLI-only SQLite recovery journal exported from @provablehq/shield-swap-cli/storage. SDK packages retain their existing runtime requirements.

  Allow inventory assets to specify only a program, with optional record-name and amount-field overrides. Resolve amount before microcredits for custom records and use the deployed unsigned integer width.

  Prefer available batch join helpers for more than two records: up to 16 credits or dedicated stablecoin records, and 15 dynamic ARC records. Validate helper interfaces, capture them in plans, and match their confirmed outputs before dependent steps. Explicit dynamic routers remain supported; tokenJoin: false selects native pairwise joins. Reservations and recovery remain off unless recordManagement.enabled is true.

  Support private fees on managed local-account writes. Prefer an eligible supplied fee record, otherwise reserve a sufficient unreserved credits record alongside the execution inputs. Pass that record through local, delegated, and devnode proving, verify it before broadcast, and retain charged private fee records after rejected executions.

  Retry automatic local Shield Swap record selection on pre-proving reservation conflicts. Keep swap terms fixed, bound retries to one scan, and preserve explicit inputs and execution errors. Export RecordReservationConflictError for input acquisition failures.

  Record per-entry rebroadcast attempts and errors without releasing uncertain inputs or preventing later entries from being reconciled. Show recovery diagnostics in CLI status and waiting results. Reject unsupported wallet fee ceilings before scanning nonempty inventory plans while allowing no-op plans.

## 0.13.0

### Minor Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

## 0.13.0-rc.0

### Minor Changes

- 9a98a2f: Generate Shield Swap freezelist witnesses automatically by default, validate local witnesses against current chain roots, and cache them while roots remain unchanged. Add a compliance-tree read action and SDK witness generator. Accept per-action literal tuples and annotated proofs alongside existing provider callbacks. Include wallet freezelist grants by default.

  Omitted proofs now resolve automatically instead of using unchecked empty witnesses. Undefined per-call proofs inherit a configured provider; null selects automatic resolution. Custom wrappers need explicit freezelist mappings. For opaque collect and rebalance records, automatic proofs and providers marked `requiresSubject` require `withdrawalAddress`. Supplied proof tuples and existing custom providers can omit it.

  Resolve Bridge ARC-22 unshield and private xReserve burn compliance proofs automatically. Local accounts generate and cache verified witnesses against current roots; wallet accounts receive signer-only derived requests. Preserve `merkleProof` strings and wallet requests, and accept single-element tuples, annotated proofs, and providers. Public burns remain independent of compliance proofs.

- 1b3e5c0: Add opt-in wallet-derived freezelist exclusion proofs, typed request and grant builders, and proof input support for private token transfers, bridge actions, and Shield Swap swaps and liquidity. Preserve existing encoded proofs and providers, and require explicit freezelist configuration and subjects when wallet-held records hide them.

## 0.12.1

## 0.12.0

### Minor Changes

- Move to the snarkVM 4.11.0 toolchain: `@provablehq/sdk` 0.12.0, `@provablehq/aleo-devnode` 0.3.0, and Leo 4.4.5. The default devnode consensus-heights list now has twenty-two entries and activates every live consensus version at genesis, so a devnode runs V21 (Varuna V3) from its first block; the SDK builds every deployment and execution against the latest Varuna version, and a node still on an earlier version rejects them. `ConsensusVersion::V22` stays a placeholder pinned to `u32::MAX`. A caller who passes an explicit `CONSENSUS_VERSION_HEIGHTS` MUST pass twenty-two heights or the WASM transaction builder panics, and MUST activate V21 by the first block that carries a transaction.

  Peer ranges on `@provablehq/veil-core` and `@provablehq/veil-aleo-devnode` now start at 0.12.0.

## 0.11.1

## 0.11.0

## 0.10.1

### Patch Changes

- caf4425: Default every hosted endpoint to the `edge.provable.com/api` gateway: the delegated prover, the record scanner, the React hook's node URL, and the shield-swap CLI's network URL. The gateway is unauthenticated and needs no consumer or JWT, so a client built from a private key and a network URL proves and scans out of the box; a provisioned key still goes through `auth`. The legacy JWT model stays supported for a caller who points the client at a legacy gateway: with `proverUrl` or the scanner `url` on `https://api.provable.com/...` and a `consumerId` + `apiKey` pair (or a `credentialStore`), a session mints at that gateway's `/jwts` and injects the token. On the default gateway the pair is carried and nothing mints. Consumer registration is retired: `registerProvableApi` is a no-op that resolves `undefined`, `username` is ignored, and a client without a pair never registers one. `authenticateProvableApi` no longer throws on a keyed or credential-less client; it resolves with `registered: false` and, without a pair, no `credentials` and no `expiration`. Bumps `@provablehq/sdk` to 0.11.10, which makes the same default change in the underlying SDK.

## 0.10.0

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

## 0.9.0

## 0.8.0

## 0.7.1

### Patch Changes

- 99defd6: Parameterize record scans with Record Scanning Service filters.

  `requestRecords` now accepts a nested `filter` carrying the service's row
  bounds — record type, producing function, commitment, and block range — plus
  pagination, so a scan returns only the records a caller asked for. A local
  account pushes the bounds to the service; a wallet (RPC) account cannot
  forward them, so Veil applies the same bounds to what the wallet returned.

  `program` is now optional. Omitting it scans every program the account holds
  records for. A wallet (RPC) account still requires it and throws when it is
  absent, since the wallet-adapter protocol has no all-programs record request.

  **Behavior change:** `statusFilter: 'all'` — the default — previously returned
  unspent records only. It sent `unspent: true`, which the service reads as
  `spent = false`, making `'all'` behave identically to `'unspent'`. The key is
  now omitted for `'all'`, so it returns both spent and unspent records as
  documented. Code that relied on the default to get spendable records should
  pass `statusFilter: 'unspent'` explicitly.

  Pagination was previously unreachable while the service clamps results to 1000
  per page, so an account holding more matching records lost the remainder with
  no signal. `resultsPerPage` and `page` now reach the service.

  A filter bound can only be evaluated against a field a record carries. A
  privacy-preserving wallet omits fields withheld under a `recordAccess` grant,
  so a bound on a withheld field matches nothing rather than being ignored —
  filter on granted fields, or scope with `program`, which every path carries.

## 0.7.0

### Minor Changes

- e93d7a3: Shorten the confirmation window to one minute, and report what the polls saw.

  `waitForConfirmation` defaulted to 300 seconds. Measured against the live testnet
  deployment, healthy confirmations land far inside that — a mint took 49.7s and an
  increase 39s, both including proving — so a transaction still absent at the limit
  is more often one the node never included than one about to arrive. The default is
  now 60_000, and callers on a congested network or a slower path raise it per client.

  This is a behaviour change: a write that previously confirmed between one and five
  minutes now throws `TransactionTimeoutError` instead of returning. Multi-hop swaps
  are the known case — one was measured at 322 seconds — and a client submitting them
  should set `confirmationTimeout` explicitly (around `400_000`) rather than take the
  default. The shield-swap README and the `createProvingConfig` reference both say so
  on the multi-hop path.

  The timeout error also reports what the polls observed. Every polling failure was
  previously swallowed, so a node that answered cleanly and consistently did not have
  the transaction was indistinguishable from one that could not be reached — and the
  message asserted the transaction "may still be pending", which is exactly backwards
  for a transaction that was dropped before inclusion. `TransactionTimeoutError` now
  carries `polls` and `absentPolls`, and its message states which case it saw. It does
  not diagnose why: the confirmed-transaction endpoint cannot tell a pending
  transaction from a dropped one on its own, so the message reports the observation
  and leaves the conclusion to the caller.

- 4be5291: Add Provable API authentication to `@provablehq/veil-aleo-sdk`, and make `Client` carry the actions layered onto it.

  `createAleoClient` now builds a single Provable API session from its credential
  options and shares it across delegated proving and record scanning, so one
  credential mints one JWT rather than each service minting its own. The returned
  wallet client carries `authenticateProvableApi()`, which resolves that session —
  registering a consumer when none is configured — and reports the credentials, the
  token expiry, whether a consumer was registered, and which paths the session
  reaches.

  New in `@provablehq/veil-aleo-sdk`:

  - `registerProvableApi({ username })` — registers a consumer and returns its id
    and API key. The key is issued once, so persist it.
  - `createProvableSession({ credentials | store, username })` — a session that
    caches its JWT, refreshes inside a five-minute expiry margin, and collapses
    concurrent mints onto one request.
  - `authenticateProvableApi(client, params?)` and `provableApiActions()` — the
    action and its decorator.
  - `ProvableCredentialStore`, with two implementations. `fileCredentialStore(path)`
    from the new `@provablehq/veil-aleo-sdk/node` subpath persists to JSON at mode
    `0600`, so a process registers on first run and reuses the consumer afterward;
    it lives behind a subpath so `node:fs` never reaches a browser bundle.
    `memoryCredentialStore()` holds credentials for the life of the process and is
    the default when a client is given neither credentials nor a store, so delegated
    proving works unconfigured — but a consumer registered there is lost at exit,
    and the API issues each key once, so anything long-lived wants persistence. An
    explicit `consumerId`/`apiKey` pair takes precedence over a store, so a rotated
    key needs no state reset.
  - `session` on `createProvingConfig`, `createRemoteScanner`, and
    `createStandaloneScanner`, and `setSession` on the providers the first two
    return. `consumerId` is now optional on both scanners — but required alongside
    `apiKey` when no session supplies tokens, since a JWT is minted from the pair;
    an incomplete pair throws at construction rather than 401ing on the first scan.
  - `username` on `createAleoClient`, choosing the name a consumer is registered
    under when one has to be. Used verbatim, so the consumer is identifiable;
    defaults to a name derived from the account address plus a random suffix.
    A taken name now fails with an error stating that credentials cannot be
    recovered from a username — the API has no endpoint that reads a consumer back
    and a duplicate registration returns nothing usable, so the stored key is the
    only copy.

  The delegated-proving path also gains the 401 re-mint retry that only record
  scanning had, and record scanning now replaces its token only when the token was
  what the service rejected, rather than on every transient failure.

  **`proverUrl` is now a base URL, and defaults.** Pass
  `https://api.provable.com/prove` and the active network is appended, mirroring
  `createRemoteScanner`'s `url`. Omit it under `mode: 'delegated'` and it falls back
  to the new `DEFAULT_PROVER_URL` export — `provingMode` already defaulted to
  `'delegated'`, so a client built without a prover used to construct fine and then
  fail on its first write. Local proving still resolves no endpoint.

  The base-URL shape is also a fix. Previously the network was baked into the value
  the caller supplied, so `switchChain` left delegated proving pointed at the network
  the client started from — and confirmation polling with it, since it read the
  network the handle was loaded with rather than the one in force. Both now follow
  the switch. A value that still carries a trailing `/mainnet` or `/testnet` is
  re-targeted rather than doubled, so existing callers keep working, and
  `ProvingConfig.url` reports the endpoint for the network currently in force rather
  than echoing the input.

  **Scanner `url` is optional too**, defaulting to the new `DEFAULT_SCANNER_URL`.
  It was `createRemoteScanner`'s only required field, so that factory now takes no
  arguments at all, and `createStandaloneScanner` needs only a view key. Together
  with the credential store's in-memory default, a delegated client and its scanner
  are buildable from nothing but a private key and a node URL.

  In `@provablehq/veil-core`, `Client` takes an accumulating `extended` type
  parameter, defaulting to `{}`, and `extend` returns
  `Client<added & existing>` instead of `Client & extended`. Chained `extend` calls
  previously dropped earlier layers from the type — a wallet client extended once
  lost `writeContract` and `recordProvider` from its type, though not at runtime.
  A decorator can now also build on the layer beneath it, and the new `Extended`
  constraint stops a decorator from shadowing `request`, `transport`, or `uid`.
  `PublicClient`, `WalletClient`, `TestClient`, and `BridgeClient` are expressed
  through the parameter. Existing code needs no change: the parameter's default
  makes a bare `Client` mean what it always did.

## 0.6.0

### Minor Changes

- 387a580: Add ARC-20/ARC-22 conformance actions (`isArc20`, `isArc22`, `checkArcConformance`, pure `checkProgramConformance`) and the `aleo_check_arc_conformance` agent tool.

  `parseProgram` now models the full snarkVM surface: `record`/`struct` declarations, `view` blocks, and every `ValueType` register variant (arrays incl. nested, external records/structs, futures, `dynamic.record`/`dynamic.future`). Breaking for code that constructs `Program` values by hand or reads register shapes: `Program` gains required `kind: 'program'`, `records`, `structs`, and `views` fields, and function inputs/outputs are now `ProgramRegister` — a `kind`-discriminated union where only plaintext registers carry `visibility`. Code that consumes `parseProgram()` output positionally (names, `hasFinalize`, mappings) is unaffected.

- bc51d70: Support array and struct values through the whole encode/decode chain: `encodePlaintextValue` encodes plain objects and arrays (including nesting, e.g. `[MerkleProof; 2]`) against ABI type descriptors, `encodeInputs` accepts them natively, record parsing handles array- and struct-valued fields bracket-aware, and codegen emits compiling element-wise decoders for array-typed record fields instead of the previous non-compiling fallthrough.
- bc51d70: Separate plaintext parsing from record parsing. Breaking — the loose/strict record parsers are removed.

  - **`parsePlaintextValue` + `parseRecord` replace `parseRecordPlaintext`/`parseRecordPlaintextLoose`.** Plaintext (literals, structs, arrays) parses into a `PlaintextValue`; records parse through `parseRecord`, which mirrors snarkVM's record grammar (owner, per-entry visibility, `_nonce`) instead of accepting both shapes loosely.
  - **Struct values are not records.** Generated struct decoders take a `StructValue` instead of a `RecordValue`, and struct-valued mapping reads decode as plaintext — no phantom owner/visibility metadata.
  - **Futures parse typed.** Transition outputs that are futures parse into `FutureValue`, and dynamic futures into their own `DynamicFutureValue`, instead of passing through as text.
  - `RecordValue.ownerMode` is renamed to `ownerVisibility`.

- bc51d70: Typed, null-honest mapping reads, decoded end-to-end from the ABI. Breaking — mapping reads that returned raw strings (typed `string` or `unknown`) now return `string | null` or a decoded value.

  - **Absence is `null`, never an error.** `readContract`/`readMapping` return `string | null` — the node answers `null` for a key that is not in the mapping (and for an unknown mapping or program), and a 404 means the request itself was malformed. Contract-instance read methods follow (`Promise<string | null>`), and 404s rethrow with the program/mapping context attached.
  - **`TransportError` carries `status` and `body`** so callers branch on structured fields instead of matching message strings.
  - **Codegen emits a value decoder per mapping** (`toSlotsMappingValue`-style): struct values guard the shape and delegate to the struct decoder; literal values decode through the strict `parseValue` with a declared-width check, so a malformed or wrong-width response throws instead of coercing silently. Generated factory read methods take native typed keys (encoded via `encodeValue`) and resolve to `Promise<Value | null>` instead of `Promise<unknown>`.
  - **`parseValue` recognizes `sign1...` signature literals** as `{ value, type: 'signature' }`.
  - Shield-swap read actions ride the generated decoders: u64-and-wider uint mapping values decode correctly (the old parser accepted only u8/u16/u32), malformed boolean values throw instead of reading as `false`, and flag reads treat absence as `false` in one place.

## 0.5.0

### Minor Changes

- Version alignment with the 0.5.0 release of the fixed Veil package group
  (agent skills + DEX API auth in `@provablehq/shield-swap-sdk`, FeeMaster
  fee payment in `@provablehq/veil-aleo-sdk`).

## 0.4.1
