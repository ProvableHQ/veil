# HYPE, PAXG, TSLAx, SPYx, and QQQx

The default registry adds twelve directed mainnet Hyperlane routes:

| Asset key | Chains connected to Aleo | Decimals |
| --- | --- | --- |
| `hype` | HyperEVM (`hyperevm`) | 18 on both chains |
| `paxg` | Ethereum and Solana | 18 on Aleo/Ethereum; 6 on Solana |
| `tslax` | Solana | 8 on both chains |
| `spyx` | Solana | 8 on both chains |
| `qqqx` | Solana | 8 on both chains |

Each chain pair supports both directions. For example, PAXG exposes
`hyperlane:ethereum/paxg->aleo/paxg`, `hyperlane:aleo/paxg->ethereum/paxg`,
`hyperlane:solana/paxg->aleo/paxg`, and `hyperlane:aleo/paxg->solana/paxg`.
HYPE uses native HyperEVM collateral. Ethereum PAXG uses ERC-20 collateral;
all four Solana assets use Token-2022 collateral.

## Published owners and migration

This branch pins the published `app_metadata` read on 2026-12-10 for testing
before the admin-owner migration. All five routes currently use
`aleo1mx0tldt5qsqymn5a3whnmf9rx2whp837jjn0tvqgxqf86zg6dvyqnc8spm` as `token_owner`.
The captured response literals are retained in
`test/fixtures/set-b-owner-metadata-2026-12-10.json`; outbound transfer inputs
must match them exactly.

The [feat/migrate-set-b-warp-route-owners](https://github.com/ProvableHQ/veil/tree/feat/migrate-set-b-warp-route-owners) branch is based on this testing configuration and contains
a separate commit that switches to the admin programs below. Merge it after
the on-chain ownership migration completes. Its registry version rejects
saved outbound plans built with the old owner while preserving unchanged routes.

| Asset | Pending owner program | Pending owner address |
| --- | --- | --- |
| HYPE | `hyp_admin_warp_hype_v2.aleo` | `aleo190emgajhtarhsmxxcez57s4xcgx54qf60szxqfp7vqdwe6ajhvpqchd4r4` |
| PAXG | `hyp_admin_warp_paxg_v2.aleo` | `aleo17p3w3u7pt3pakw73a7h4lwdajetr5tqcrfkjm439dt4w84s83qxq69623m` |
| TSLAx | `hyp_admin_warp_tslax_v2.aleo` | `aleo1k9ap653zv7kw5twcehck78ndx5chwpwej7ta4zfgv8e2af037grsg8wnct` |
| SPYx | `hyp_admin_warp_spyx_v2.aleo` | `aleo1cpw282wrdkssavsaznjumwmfkzjcz9rc495arxtmr6f3e09p8cxq69804g` |
| QQQx | `hyp_admin_warp_qqqx_v2.aleo` | `aleo1ek2qvcd293fq2qfqpy6qk4z75v3d5ams5xl22j0qc46h5cehxq8svqtacx` |

Registry `active` means the SDK execution metadata is populated. Mint/burn
permissions, pauses, and relayer configuration independently determine whether
a transfer can complete. The December 9 snapshots recorded no mint/burn role
entries; those historical reads do not establish the current permission state.
No fund-moving validation was performed for this change.

## Amounts and privacy

Amounts use raw collateral units. The xStocks' scaled UI amount multipliers
are not applied. PAXG amounts involving Solana MUST fit six decimal places;
Ethereum ↔ Aleo transfers retain eighteen-decimal precision. Solana PAXG's
reviewed mint has a transfer-fee extension with both fee schedules set to zero.
All four Solana mints have no active transfer-hook program. The xStock mints
were initialized, unfrozen, and unpaused, with no transfer-fee extension.

Deposits mint public Aleo balances and withdrawals burn public balances.
Unshield private records before a withdrawal. Privacy actions use
`shield_arc22_<asset key>.aleo` and the shared
`shield_arc22_freezelist.aleo` for automatic unshield proofs.

## Quote and execute

The [ARC-22 example](../examples/README.md#arc22-hyperlane-routes) supports every
new direction. Quoting uses public addresses and requires no keys:

```sh
export BRIDGE_ARC22_ROUTE_ID='hyperlane:hyperevm/hype->aleo/hype'
export BRIDGE_ARC22_AMOUNT='0.0001'
export BRIDGE_ARC22_SENDER='<HyperEVM address>'
export BRIDGE_ARC22_RECIPIENT='<Aleo address>'
EXECUTE_BRIDGE= node --import tsx packages/bridge/examples/arc22-hyperlane.ts
```

The HyperEVM RPC override is `BRIDGE_LIVE_HYPEREVM_RPC_URL`, defaulting to
`https://rpc.hyperliquid.xyz/evm`. HyperEVM source execution uses the existing
`BRIDGE_EVM_PRIVATE_KEY` option. Follow the example's explicit execution opt-in
and durable checkpoint instructions for testing against the configured owners.

## Deployment evidence and recovery

The five `test/fixtures/{hype,paxg,tslax,spyx,qqqx}-mainnet.json` files retain
the original observed Aleo metadata and proposed admin configuration, program editions
and SHA-256 checksums, reciprocal router enrollments, pause entries, and gas
configuration. Solana fixtures retain finalized account bytes and slots;
EVM fixtures retain block numbers, router code hashes, collateral, and
Mailbox security settings. Each route pins the SHA-256 of its fixture.
The separate December 10 owner fixture pins the current published app metadata
without rewriting the historical deployment snapshots; each outbound route also
pins its SHA-256. Runtime execution never fetches mutable deployment data to
choose identifiers.

Solana → Aleo uses 60,000 destination gas plus 400,000 Overhead IGP gas.
Aleo → Solana uses 300,000 gas; Aleo → Ethereum PAXG uses 68,000;
Aleo → HyperEVM HYPE uses 44,000. Quotes read current gas prices separately
from these configured gas limits.

EVM Mailbox and IGP identifiers are corroborated by Hyperlane registry commit
[`ed1c2e665fd3de412c0f75f65d69cdbd0bcd9c30`](https://github.com/hyperlane-xyz/hyperlane-registry/tree/ed1c2e665fd3de412c0f75f65d69cdbd0bcd9c30/chains).
The Solana decoding schema is pinned to Hyperlane monorepo commit
[`45c0988962fd0c931fc18221bd21c60f458dd732`](https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/token/adapters/serialization.ts).
The route deployments themselves are pinned by captured chain evidence.

The registry version is `2026-12-10.hyperlane-set-b-onchain-owners.1`.
Outbound set B plans from the initial `2026-12-09.hyperlane-set-b.1` snapshot
are rejected because they contain the proposed admin owners. Unchanged routes
remain compatible. December 7 plans and
checkpoints remain compatible when their route, asset, and chain fingerprints
match. New routes cannot use an older registry label. Earlier compatibility
rules, including rejection of stale jitoSOL/NVDAx owner metadata, remain in force.

Validation on 2026-12-10 passed all twelve directed read-only quotes and five
collateral checks (Ethereum PAXG plus all four Solana assets). The checks
explicitly disabled fund-moving cases. Quotes do not validate the pending
Aleo owner rotation or mint/burn permission grants.
