# Loyalty dApp

The reference app uses the clients in `src/lib/aleo.ts` for the loyalty program.
The loyalty program has no freezelist proof input, so its calls require no
freezelist algorithm grants.

For an ARC-22 payment flow added to this app, import `freezelistProofRequest`,
`freezelistProofGrant`, and `FREEZELIST_PROOF_ALGORITHM` from
`@provablehq/veil-core`. Check the connected wallet's `algorithmsSupported()` and
include a grant for each executed proof slot in the wallet connection options.
For an explicit ARC-22 private token transfer, the inputs are recipient,
amount, record, and proof; the proof grant uses zero-based position 3.

Pass the selected record to `walletClient.transfer({ record, ... })` and the
request to `merkleProof`. The request's `freezelistProgram` must name the
program owning the root checked by the deployed token. Omit `address` for a
signer proof; provide the actual subject for recipient or withdrawal proofs.
The wallet resolves these inputs during execution, and failures should remain
visible to the caller. See the [core example](../../packages/core/README.md#wallet-generated-freezelist-proofs)
for the complete input and grant shape.

Shield Swap integrations use automatic proof resolution and include freezelist
grants in `shieldSwapAlgorithmGrants()` by default. Custom wrapper deployments
must pass matching `freezelists` configuration to the grant helper and
`shieldSwapActions`. See [Shield Swap proofs](../../packages/shield-swap/README.md#freezelist-proofs).

Fee-tier discovery through `client.api.getFeeTiers()` is public and requires no
wallet authentication or API token.

Bridge ARC-22 unshielding and private xReserve burns also resolve compliance
proofs automatically. Omit `merkleProof` and supply the matching
`unshieldFreezelistProofGrant` or `xReserveBurnFreezelistProofGrant` when connecting
the wallet. Local SDK clients generate and cache the witness instead. See
[Bridge compliance proofs](../../packages/bridge/README.md#automatic-compliance-proofs).


For an xStock payment or DEX flow added to this app, keep record, fee, and
transaction amounts in raw units. Configure `shieldSwapActions({ xstock: { baseUrl, store } })`
with the trusted Wallet Services protocol v1 authority and a shared durable
evidence store. A source multiplier belongs to the mint, independently of the
connected wallet account. `client.getTokenXstockMultiplier({ token })` with
`formatXstockShares` displays raw holdings as shares; `client.quote({ amountIn: { shares } })`
prepares an explicit share swap while leaving the resulting quote in raw units.
The [canonical demo](../../examples/e2e-demo.ts) shows the conversion boundary.

`client.swap({ quote })` re-checks a share quote's multiplier before the wallet
is asked to prove and throws `XstockMultiplierChangedError` when the factor or
debit changed; the dApp MUST then quote again and obtain a new review. A wallet
proves and broadcasts in one step, so a wallet host MUST enforce its own check
at its authorization boundary. Missing or expired metadata MUST NOT default to
factor one. The loyalty program's existing credits and points retain their
current units. See [xStock amounts](../../packages/dex-utils/README.md#xstock)
for source identity, storage, and re-check rules.

A share quote also rejects network or API-origin changes during preparation. A
dApp MUST discard that quote and start again after switching networks.
