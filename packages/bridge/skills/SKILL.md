---
name: aleo-bridge
description: Integrate Aleo bridge routes using the packaged Circle xReserve and Hyperlane examples, including quoting, execution, and recovery.
---

# Bridge SDK

Start with the [packaged tutorial](../examples/README.md). It lists supported
example routes, dependencies, environment variables, and execution commands.
The examples use the public `@provablehq/aleo-bridge-sdk` API and ship in the
npm package; a repository checkout is not required.

## Locate the installed resources

From the consuming project, resolve this guide or the tutorial without assuming
a package manager's directory layout:

```sh
node -p "require.resolve('@provablehq/aleo-bridge-sdk/skills/SKILL.md')"
node -p "require.resolve('@provablehq/aleo-bridge-sdk/examples/README.md')"
```

Follow the tutorial's install and copy instructions before running TypeScript.
Copy the whole examples directory: route entrypoints import sibling helpers.

## Choose a route

- Circle xReserve: `usdc-to-usdcx.ts` and `usdcx-to-usdc.ts`.
- Ethereum to Aleo through Hyperlane: `eth-to-aleo.ts` and `wbtc-to-aleo.ts`.
- Aleo to Ethereum through Hyperlane: `eth-to-ethereum.ts`,
  `wbtc-to-ethereum.ts`, and `usdt-to-ethereum.ts`.
- Solana through Hyperlane: `sol-to-aleo.ts` and `sol-to-solana.ts`.
- jitoSOL through Hyperlane: `arc22-hyperlane.ts` with
  `hyperlane:solana/jitosol->aleo/jitosol` or `hyperlane:aleo/jitosol->solana/jitosol`.
  On-chain pause flags independently gate mints and burns on these active registry routes.
- NVDAx through Hyperlane: `arc22-hyperlane.ts` with
  `hyperlane:solana/nvdax->aleo/nvdax` or `hyperlane:aleo/nvdax->solana/nvdax`.
  Both chains use 8 decimals; Solana uses Token-2022. Amounts use raw mint units,
  without the mint's scaled UI multiplier. See the [deployment guide](../docs/nvdax.md).
- HYPE, PAXG, TSLAx, SPYx, and QQQx through `arc22-hyperlane.ts`.
  HYPE uses HyperEVM; PAXG uses Ethereum or Solana; the xStocks use Solana.
  PAXG amounts involving Solana must fit 6 decimals. Mint/burn permissions and on-chain pauses still apply. See the [deployment notes](../docs/set-b.md).
- USDG through Hyperlane in both directions: `usdg-ethereum.ts` for
  Ethereum ↔ Aleo and `usdg-solana.ts` for Solana ↔ Aleo. Pass `to-aleo` or
  `from-aleo`; the tutorial documents quote-only runs and checkpoint recovery.

Read the selected script and its helper before executing. These examples target
mainnet. They quote without submitting by default; submission requires the
explicit `EXECUTE_BRIDGE` acknowledgement documented in the tutorial. Review
the configured route, amount, recipient, balances, and fees first.

## Follow the lifecycle

Use `quote` to obtain the transfer plan, then `execute` and `wait`. Persist
`onCheckpoint` output when a transfer must survive process interruption. A
polling timeout does not prove transaction failure: use `recover` with the
saved checkpoint and follow its returned next operation instead of repeating
`execute`. `resume` and `complete` may require another transaction signature.
Store private keys and private-mint secret nonces separately from checkpoints.

The package README documents the public SDK API. The `/agent` and `/mcp`
entrypoints expose structured tooling; these Markdown and TypeScript resources
provide the integration walkthrough.


### xStock share amounts

Existing amount inputs remain raw token units, before the xStock UI multiplier.
For explicit shares, configure `createBridgeClient({ xstock: { baseUrl, store } })`
and pass shares as the quote amount:
`bridge.quote({ source, destination, recipient, amount: { shares: '1' } })`.
It verifies both bridge representations against the authoritative binding and
returns the usual quote, whose raw plan keeps the original shares and multiplier
as `xstockShares`.
`bridge.execute({ plan })` re-checks that multiplier before any wallet interaction
and, for Aleo sources, again after proving; a changed factor or debit throws
`XstockMultiplierChangedError`, and the plan and quote MUST be rebuilt and
reviewed again. Missing, expired, pending-update, or regressed evidence MUST stop
share conversion; never assume factor one. See
[`@provablehq/dex-utils`](../../dex-utils/README.md#xstock) for authority and storage rules.
