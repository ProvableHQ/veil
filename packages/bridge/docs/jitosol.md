# jitoSOL on Solana and Aleo

The default registry registers both Hyperlane directions as `active`:

- `hyperlane:solana/jitosol->aleo/jitosol`
- `hyperlane:aleo/jitosol->solana/jitosol`

Registry availability means the execution configuration is populated. On-chain
pauses independently gate mints and burns. Both routes probe `pause__[false]` on
`hyp_warp_token_jitosol_v2.aleo` and `shield_arc22_jitosol.aleo`; the existing
execution guard rejects a positively paused route before requesting a signature.
Unpausing the deployment requires no SDK availability change.

The caller selects `asset: 'jitosol'` on both chains. Both assets have 9 decimals;
one atomic unit is `0.000000001` jitoSOL. Bridging uses public Aleo balances.
`shield` and `unshield` use the ARC-22 token program, and automatic unshield
proofs use `shield_arc22_freezelist.aleo`. A compatible wallet needs the grant
returned by `unshieldFreezelistProofGrant` for the unshield proof input.

## Reviewed deployment

The deployment was read on 2026-12-03 without signing or submitting transactions.
The recorded Aleo app metadata reports token type `1`, local/remote decimals
`9/9`, and zero custom ISM and hook addresses, selecting the Mailbox defaults.
The Solana token account also has no custom ISM and selects its Mailbox default.

| Identifier | Pinned value |
| --- | --- |
| Aleo warp program (edition 0) | `hyp_warp_token_jitosol_v2.aleo` |
| Aleo warp address | `aleo1ddzfn6efsuud7lrskycw9mvyzus04jyfu2pqhe0h9jpur8c7dv9sg8e8dt` |
| Aleo token program | `shield_arc22_jitosol.aleo` |
| Aleo freezelist | `shield_arc22_freezelist.aleo` |
| Aleo Hyperlane domain | `1634493807` |
| Solana Hyperlane domain | `1399811149` |
| Solana warp program | `gMNoFLzCT5qAyURkcuKrtjqs4ptZvc88PqFiC9Ws9kF` |
| Solana token PDA | `2Bwri3FCjx5wY9bqsGHXyfxRWo7NiByyyhsefjNGXTbf` |
| Dispatch authority PDA | `4vmByP37yvEJCmwje4Gaz1ijyvRHqyC27KDjPDH5Lkhd` |
| Collateral mint | `J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn` |
| Collateral token program | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` |
| Collateral escrow PDA | `F8sAgKcK5zR4UBhaC4XZv1BAyZJGmsB23FwwgZJ4YyaX` |
| Solana Mailbox | `E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi` |
| Overhead IGP | `AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF` |
| Terminal IGP | `JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M` |

Solana → Aleo gas payment uses the token account's **60,000** destination gas
plus the Overhead IGP's **400,000** overhead for Aleo: **460,000** total.
Aleo → Solana uses the enrolled router's **300,000** gas. These are gas units;
quotes read current gas prices to calculate the SOL or ALEO payment.

The Solana router's enrolled Aleo bytes match the Aleo warp address above.
The Aleo router's enrolled Solana bytes match the Solana warp program above.
The mint and escrow are owned by classic SPL Token, and the mint reports 9 decimals.

## Provenance and future updates

Aleo app metadata was read again on 2026-12-07. The current configuration owner
is `aleo1m239fgeg7frrz6w3q5c7lygf57g5usq7262k6rkzqh5fsj5mpu8sat26le`. The new mapping literal and its source are recorded in
`test/fixtures/warp-owner-metadata-2026-12-07.json`; the original deployment snapshot stays unchanged.
The registry version is `2026-12-07.hyperlane-owner-metadata.1`. Saved outbound plans and prepared transactions
from earlier registry versions require a new plan because their owner metadata changed.

The repository records account bytes and Aleo mapping literals in
`packages/bridge/test/fixtures/jitosol-mainnet.json`. Its SHA-256 is
`347c86285301f690e02fd9e88a2f4b2062997a61afbd7eedae6a9ae693badc45`.
The Solana reads used `finalized` commitment at slots **477073639** (token,
mint, and escrow) and **477073825** (IGP accounts).

Sources:

- [Aleo warp program](https://explorer.provable.com/program/hyp_warp_token_jitosol_v2.aleo),
  [app metadata](https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_jitosol_v2.aleo/mapping/app_metadata/true),
  and [enrolled Solana router](https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_jitosol_v2.aleo/mapping/remote_routers/1399811149u32).
- [Solana token account](https://explorer.solana.com/address/2Bwri3FCjx5wY9bqsGHXyfxRWo7NiByyyhsefjNGXTbf),
  decoded using the [pinned Hyperlane account schema](https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/token/adapters/serialization.ts)
  and [IGP schema](https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/gas/adapters/serialization.ts).
- [Hyperlane Registry collateral reference](https://github.com/hyperlane-xyz/hyperlane-registry/blob/44533d1c3a80ef5c94c30afd9dac19d054874fea/deployments/warp_routes/jitoSOL/eclipsemainnet-solanamainnet-config.yaml).
  This file corroborates the jitoSOL mint and decimals for the Eclipse–Solana
  route. It does not describe the Aleo router; execution accounts are pinned
  independently from the recorded mainnet reads.

When deployment identifiers or gas configuration change, review both chains,
update the snapshot and metadata, and bump the registry version. Existing routes
from `2026-11-04.verulink-bsc.1` remain recoverable only while their deployment
fingerprints match. No transaction or mint/burn test was run for this addition.
