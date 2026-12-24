---
'@provablehq/aleo-bridge-sdk': minor
---

Add private inbound Hyperlane minting through recipient address commitments and
private outbound token transfers with explicit fee quotes, compliance proofs,
and reviewed deployment metadata. Add claimable-balance discovery, checkpoints,
and recovery that retain encrypted claim transactions for rebroadcast until
acceptance or rejection. Reject reused encodings before new deposits and keep
automatic dispatch funding distinct from a private execution-fee record.

Include a testnet ETH mint, claim, withdrawal, and recovery example. Enable
private Hyperlane metadata across all 17 active mainnet non-ALEO pairs in
`DEFAULT_BRIDGE_REGISTRY` (migrating mainnet USDT to
`hyp_warp_token_usdt_v3.aleo` and `shield_arc22_usdt.aleo`), while preserving
existing public Hyperlane routes and keeping native ALEO routes public-only.
