# NVDAx on Solana and Aleo

The default registry supports both mainnet Hyperlane directions:

- `hyperlane:solana/nvdax->aleo/nvdax`
- `hyperlane:aleo/nvdax->solana/nvdax`

Select `asset: 'nvdax'` on both chains. Both assets use 8 decimals, so one
atomic unit is `0.00000001` NVDAx. SDK amounts use raw mint units without applying
the Solana mint's scaled UI amount multiplier. Explicit share input uses
`quote({ amount: { shares } })`, backed by the authoritative registry and fresh evidence;
see [xStock amounts](../../dex-utils/README.md#xstock). Bridges mint or burn public Aleo
balances; unshield private records before an outbound transfer. Privacy
conversions use `shield_arc22_nvdax.aleo`, with automatic unshield proofs against
`shield_arc22_freezelist.aleo`.

## Reviewed deployment

The deployment was read on 2026-12-04 without signing or submitting transactions.
Aleo warp edition 0 and token edition 2 were inspected. The router has minter
and burner role `3u16` on the token program. Both Aleo pause entries were absent;
the deployed programs treat absence as unpaused. Registry availability describes
a populated execution configuration; later on-chain pauses can prevent transfers.

| Identifier | Pinned value |
| --- | --- |
| Aleo warp program | `hyp_warp_token_nvdax_v2.aleo` |
| Aleo warp address | `aleo1ytv745rchfc3q7w3rk2hmuqkg8n8zautwfgwz4xnamwcryc9dcrqx6e272` |
| Aleo token program | `shield_arc22_nvdax.aleo` |
| Aleo freezelist | `shield_arc22_freezelist.aleo` |
| Aleo domain | `1634493807` |
| Solana domain | `1399811149` |
| Solana warp program | `5BcC2tNPyc83HijmS2bosgwNWLXZRnj693FimKm923PL` |
| Solana token PDA | `BiwktxG2Q8L2Sq6mrD65XxFWqe7oL4gjtFRsQh74Xjhw` |
| Dispatch authority PDA | `8dZootaHfRovvPWtdpyEyBAoU3z4gDUQcZw6n9z2NhUF` |
| Collateral mint | `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh` |
| Token-2022 program | `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` |
| Collateral escrow PDA | `Cxq9X19CfD4R5rt1We14QGgL4RwzcMYoTFni4iWmRqnA` |
| Solana Mailbox | `E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi` |
| Solana Mailbox default ISM | `CaLiNiZpuWz9ddBqthAdX22QMRELEiw2pm1UQnsRnC91` |
| Overhead IGP | `AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF` |
| Terminal IGP | `JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M` |

The routers' reciprocal enrollments match these program addresses. Both use
their Mailbox default ISM. Aleo also selects its Mailbox default and required
hooks. Solana's Token-2022 mint was initialized, its default account state was
unfrozen, its pause extension was unpaused, and its transfer-hook program was
unset. No transfer-fee extension was configured. The SDK does not supply extra
transfer-hook accounts; review changes to those mint extensions before updating
this route's deployment metadata.

Solana → Aleo quotes use the token's **60,000** destination gas plus the
Overhead IGP's **400,000** gas: **460,000** total. Aleo → Solana uses the
enrolled router's **300,000** gas. These are gas units; quotes read current
gas-oracle prices to compute SOL or ALEO payment. Source transaction fees and
Solana account rent are separate from the transferred NVDAx amount.

## Quote and execute

Run from the Veil root with public addresses; quoting needs no signing key:

```sh
export BRIDGE_ARC22_ROUTE_ID='hyperlane:solana/nvdax->aleo/nvdax'
export BRIDGE_ARC22_AMOUNT='0.0001'
export BRIDGE_ARC22_SENDER='<Solana address>'
export BRIDGE_ARC22_RECIPIENT='<Aleo address>'
EXECUTE_BRIDGE= node --import tsx packages/bridge/examples/arc22-hyperlane.ts
```

For the reverse direction, select `hyperlane:aleo/nvdax->solana/nvdax` and
exchange the source and recipient addresses. Follow the
[ARC-22 tutorial](../examples/README.md#bat-usdg-zec-jitosol-and-nvdax-live-quotes-transfers-and-recovery)
for source keys, the explicit execution acknowledgement, and a unique durable
checkpoint path. Reuse that path after interruption; a timeout does not prove
failure and is not permission to submit a second transfer.

## Snapshot provenance

Aleo app metadata was read again on 2026-12-07. The current configuration owner
is `aleo13edp6ke6nycqevfyxp0xg2xa3wuvmsxwntjtw4r2uhuhx0fskuxqjz5h2q`. The new mapping literal and its source are recorded in
`test/fixtures/warp-owner-metadata-2026-12-07.json`; the original deployment snapshot stays unchanged.
The registry version is `2026-12-07.hyperlane-owner-metadata.1`. Saved outbound plans and prepared transactions
from earlier registry versions require a new plan because their owner metadata changed.

The recorded account bytes and Aleo mapping literals are in
`test/fixtures/nvdax-mainnet.json`, with SHA-256
`3c93ca53a32a3deda9fa16a7feed226f27fa019ba106f79c81fde668deda5526`.
Solana reads used `finalized` commitment at slots **477518951** and **477518953**.
The route's `registryCommit` pins the upstream decoding schema revision; the
NVDAx deployment comes from the captured chain accounts, rather than an upstream
warp-route catalog entry.

Sources:

- [Aleo warp program](https://explorer.provable.com/program/hyp_warp_token_nvdax_v2.aleo),
  [app metadata](https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_nvdax_v2.aleo/mapping/app_metadata/true),
  and [Solana enrollment](https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_nvdax_v2.aleo/mapping/remote_routers/1399811149u32).
- [Solana router configuration](https://explorer.solana.com/address/BiwktxG2Q8L2Sq6mrD65XxFWqe7oL4gjtFRsQh74Xjhw)
  and [NVDAx mint](https://explorer.solana.com/address/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh).
- [Pinned Hyperlane token schema](https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/token/adapters/serialization.ts).

The initial NVDAx registry version was `2026-12-04.hyperlane-nvdax.1`. Prior jitoSOL and
older checkpoints remain recoverable only while their route deployment
fingerprints match. No fund-moving NVDAx transfer was run for this integration.
