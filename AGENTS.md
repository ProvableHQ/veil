# Veil

Veil is the Aleo SDK (`@provablehq/veil-*` packages).

## Trading on Shield Swap (start here for the DEX)

To USE Shield Swap — set up an account, get a testnet airdrop, discover
pools, make private swaps, provide liquidity, collect earnings — start from
the single entrypoint
[`packages/shield-swap/skills/SKILL.md`](./packages/shield-swap/skills/SKILL.md)
and follow its runbooks. It covers account bootstrap (including invite-code
redemption and returning-user config), and every trading flow, with
runnable scripts. Read it BEFORE improvising against the SDK.

## Using Veil

To build on Veil in your own project, see the [README](./README.md) and the
documentation site under [`site/`](./site). This section maps the packages to
what you are building; each package's own README carries the API and examples.

Every package builds on `@provablehq/veil-core`. What you add to it depends on where the
signing keys live and what you are integrating.

### Packages

| Package | Reach for it when | Docs |
| --- | --- | --- |
| `@provablehq/veil-core` | You want a typed, viem-style client to read Aleo state or write to contracts. The foundation every other package extends. Ships agent tool schemas (`@provablehq/veil-core/agent`) and MCP tools (`@provablehq/veil-core/mcp`). | [README](./packages/core/README.md) |
| `@provablehq/veil-aleo-react-hooks` | You are building a browser dApp and want React context + hooks (`VeilProvider`, `useVeilWallet`) over a connected wallet. | [README](./packages/react/README.md) |
| `@provablehq/veil-aleo-wallet-adapter` | You need the framework-agnostic layer that turns a Provable/Aleo wallet adapter (Shield, Leo, Puzzle, Fox) into a Veil account. `@provablehq/veil-aleo-react-hooks` wraps this; reach for it directly outside React. | [README](./packages/wallet-adapter/README.md) |
| `@provablehq/veil-aleo-sdk` | Your code holds a private key directly (bots, scripts, servers, CI) and must sign and prove locally. Pulls in the Provable WASM SDK. | [README](./packages/provable-sdk/README.md) |
| `@provablehq/shield-swap-sdk` | You are integrating the Shield Swap AMM/DEX — swaps, liquidity, pool reads. Ships agent tool schemas (`@provablehq/shield-swap-sdk/agent`) and MCP tools (`@provablehq/shield-swap-sdk/mcp`). | [README](./packages/shield-swap/README.md) |
| `@provablehq/shield-swap-cli` | You want to trade on Shield Swap from a terminal, or script it, rather than build against the client. Installs the `shield-swap` command; separate from the SDK so a library consumer never pulls it in. | [README](./packages/shield-swap-cli/README.md) |
| `@provablehq/veil-leo` | You build, compile, or deploy Leo programs from TypeScript — including compiling programs during testing, where it pairs with `@provablehq/veil-aleo-devnode` to build and deploy against a local node. Requires the `leo` binary on `PATH`. | [README](./packages/leo/README.md) |
| `@provablehq/dex-utils` | You need actions or exact math for an exchange- or issuer-specific instrument outside Shield Swap or the bridge, which already include it. One subpath per domain; today `@provablehq/dex-utils/xstock` for xStock multipliers and share conversion. | [README](./packages/dex-utils/README.md) |
| `@provablehq/veil-codegen` | You want typed TypeScript bindings generated from a program ABI. Ships the `veil-codegen` CLI; use it as a build-time dev dependency. | [README](./packages/codegen/README.md) |
| `@provablehq/veil-aleo-devnode` | You run a local Aleo node in tests or local development. Spawns the `aleo-devnode` binary, which installs from npm as `@provablehq/aleo-devnode` (or point `devnodePath` at your own build). | [README](./packages/devnode/README.md) |

`@provablehq/aleo-bridge-sdk` (cross-chain bridge client) versions in lockstep
with the `veil-*` packages and follows the same compatibility rules: deprecated
options stay supported until the next major release.

### Common setups

- **Building a frontend dApp.** Install `@provablehq/veil-aleo-react-hooks` and the wallet adapters
  you support. The user's wallet holds the keys and proves, so your app carries
  no private key or proving config. `@provablehq/veil-aleo-react-hooks` pulls in `@provablehq/veil-core` and
  `@provablehq/veil-aleo-wallet-adapter` for you.

- **Giving an agent the ability to use Aleo.** Start from `@provablehq/veil-core` plus its
  `@provablehq/veil-core/agent` (tool schemas) and `@provablehq/veil-core/mcp` (MCP tools) entry
  points. If the agent holds its own key and signs unattended, add
  `@provablehq/veil-aleo-sdk`. For DEX actions, add `@provablehq/shield-swap-sdk` and its
  `/agent` and `/mcp` entry points.

- **Integrating Aleo into a CLI, server, or custodial service.** Use
  `@provablehq/veil-core` with `@provablehq/veil-aleo-sdk` — you hold the private key and sign and
  prove locally (delegated proving or fully local). Add `@provablehq/veil-leo` to build or
  deploy programs, and `@provablehq/veil-codegen` to generate typed bindings for the
  contracts you call.

- **Integrating Shield Swap.** Always start with `@provablehq/shield-swap-sdk` on top of a
  client, then pick the client by where the keys live:
  - *In a frontend* — pair it with `@provablehq/veil-aleo-react-hooks`; the connected wallet signs and
    proves.
  - *In an agent trader* — pair it with `@provablehq/veil-aleo-sdk` and the
    `@provablehq/shield-swap-sdk/agent` and `/mcp` tooling.
  - *In a programmatic trader or bot* — pair it with `@provablehq/veil-aleo-sdk`
    (local key, delegated or local proving). On-chain pool reads need only a
    transport — no key, proving, or scanner. Most DEX API endpoints beyond
    pool/token discovery are bearer-gated: authenticate once with the account
    (`client.authenticateApi()`) or pass a provisioned `apiToken`.

### Registering with the Provable API

Delegated proving (DPS) and the hosted Record Scanner Service run on the
Provable gateway at `https://edge.provable.com/api`, which every SDK default
targets. The gateway is unauthenticated: there is no consumer to register and
no JWT to mint, and a client with nothing but a private key and a network URL
proves and scans. An operator may hand out a provisioned API key; pass it as
`auth: { mode: 'api-key', value }` and every request carries it in `X-API-Key`.

The legacy gateway, `https://api.provable.com`, still authenticates with JWTs
minted from a consumer id and API key. A caller who points `proverUrl` or
the scanner `url` at it and passes `consumerId` and `apiKey`
(or a `credentialStore`) gets a session that mints at that gateway's `/jwts`
and injects the token. On the default gateway the pair is carried and nothing
mints, since edge has no JWT route. Consumer registration is retired:
`registerProvableApi` is a no-op and `username` is ignored. The integration
matrices read a provisioned key from `EDGE_PROVABLE_API_KEY` and a legacy pair
from `ALEO_CONSUMER_ID` and `ALEO_DPS_API_KEY`.

## Contributing to Veil

If you are changing this repo — editing, adding to, or refactoring any `@provablehq/veil-*`
package — the contributor constraints are **required reading and binding**:

@.agents/contributors.md

They are also at [`.agents/contributors.md`](./.agents/contributors.md) for any
tool that does not resolve the import above.
