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

## Activation prerequisite

This is a preparatory integration for merging after route activation. The
December 9 read-only snapshots still report the prior Aleo owner and no
`address_to_role` entry granting the warp programs mint/burn permissions.
The registry intentionally uses the maintainer-supplied admin owners below,
whose program addresses were independently verified. The supplied owner must
match `app_metadata` and mint/burn permissions must be granted before transfers.
No fund-moving validation was performed for this addition.

Registry `active` means the SDK execution metadata is populated. It does not
establish that the on-chain owner rotation, mint/burn activation, or relayer
configuration has completed. Existing on-chain pause checks remain enabled.

| Asset | Owner program | Configured owner |
| --- | --- | --- |
| HYPE | `hyp_admin_warp_hype_v2.aleo` | `aleo190emgajhtarhsmxxcez57s4xcgx54qf60szxqfp7vqdwe6ajhvpqchd4r4` |
| PAXG | `hyp_admin_warp_paxg_v2.aleo` | `aleo17p3w3u7pt3pakw73a7h4lwdajetr5tqcrfkjm439dt4w84s83qxq69623m` |
| TSLAx | `hyp_admin_warp_tslax_v2.aleo` | `aleo1k9ap653zv7kw5twcehck78ndx5chwpwej7ta4zfgv8e2af037grsg8wnct` |
| SPYx | `hyp_admin_warp_spyx_v2.aleo` | `aleo1cpw282wrdkssavsaznjumwmfkzjcz9rc495arxtmr6f3e09p8cxq69804g` |
| QQQx | `hyp_admin_warp_qqqx_v2.aleo` | `aleo1ek2qvcd293fq2qfqpy6qk4z75v3d5ams5xl22j0qc46h5cehxq8svqtacx` |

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
and durable checkpoint instructions after the activation prerequisites are met.

## Deployment evidence and recovery

The five `test/fixtures/{hype,paxg,tslax,spyx,qqqx}-mainnet.json` files retain
observed Aleo metadata separately from configured metadata, program editions
and SHA-256 checksums, reciprocal router enrollments, pause entries, and gas
configuration. Solana fixtures retain finalized account bytes and slots;
EVM fixtures retain block numbers, router code hashes, collateral, and
Mailbox security settings. Each route pins the SHA-256 of its fixture.
Runtime execution never fetches mutable deployment data to choose identifiers.

Solana → Aleo uses 60,000 destination gas plus 400,000 Overhead IGP gas.
Aleo → Solana uses 300,000 gas; Aleo → Ethereum PAXG uses 68,000;
Aleo → HyperEVM HYPE uses 44,000. Quotes read current gas prices separately
from these configured gas limits.

EVM Mailbox and IGP identifiers are corroborated by Hyperlane registry commit
[`ed1c2e665fd3de412c0f75f65d69cdbd0bcd9c30`](https://github.com/hyperlane-xyz/hyperlane-registry/tree/ed1c2e665fd3de412c0f75f65d69cdbd0bcd9c30/chains).
The Solana decoding schema is pinned to Hyperlane monorepo commit
[`45c0988962fd0c931fc18221bd21c60f458dd732`](https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/token/adapters/serialization.ts).
The route deployments themselves are pinned by captured chain evidence.

The registry version is `2026-12-09.hyperlane-set-b.1`. December 7 plans and
checkpoints remain compatible when their route, asset, and chain fingerprints
match. New routes cannot use an older registry label. Earlier compatibility
rules, including rejection of stale jitoSOL/NVDAx owner metadata, remain in force.

Validation on 2026-12-10 passed all twelve directed read-only quotes and five
collateral checks (Ethereum PAXG plus all four Solana assets). The checks
explicitly disabled fund-moving cases. Quotes do not validate the pending
Aleo owner rotation or mint/burn permission grants.
