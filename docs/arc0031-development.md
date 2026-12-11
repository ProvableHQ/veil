# ARC-0031 development dependencies

The Veil implementation is on `feat/add-support-for-arc0031`. It uses only the
SDK's JavaScript helpers over existing address primitives. No snarkVM or Rust
revision is part of ARC-0031 support.

| Repository | Development branch | Reference |
| --- | --- | --- |
| Provable SDK | `feat/add-support-for-arc0031` | [PR #1464](https://github.com/ProvableHQ/sdk/pull/1464), includes `ceea811c` and `033b1245` |
| shield-core | `feat/arc-0031-support` | [PR #637](https://github.com/ProvableHQ/shield-core/pull/637), includes `dc10c36b` |
| shield-extension | `feat/arc-0031-support` | [PR #1250](https://github.com/ProvableHQ/shield-extension/pull/1250), includes `93c28076` |

Veil directly depends on the SDK branch. The Shield branches are corresponding
wallet integrations; Veil does not import Shield internals. The wallet adapter
uses its existing execution protocol and does not require an ARC-specific
aleo-dev-toolkit API. A wallet must still support the selected native/token
transfer and any record input requests the caller supplies.

Build the local JavaScript SDK first:

```sh
cd ../sdk
git switch feat/add-support-for-arc0031
yarn build:sdk
```

After installing Veil dependencies, link `../sdk/sdk` at the root and at the SDK,
bridge, and Shield Swap package resolutions. With checkouts side by side, pnpm
can create the local development links:

```sh
pnpm link ../sdk/sdk
pnpm --dir packages/provable-sdk link ../../../sdk/sdk
pnpm --dir packages/bridge link ../../../sdk/sdk
pnpm --dir packages/shield-swap link ../../../sdk/sdk
```

These links are local development state. Do not commit absolute paths or invent
a published SDK version. Dependency reinstalls can replace links. The published
SDK ranges currently lack the new exports; before releasing Veil, publish the
SDK helpers, raise the SDK dependency/optional-peer floors in the root, SDK,
bridge, and Shield Swap manifests, and regenerate `pnpm-lock.yaml` with the
actual release. Reconcile other dependency-branch features needed by consumers
before claiming complete cross-repository validation.

The default recipient resolver verifies native credits delivery on mainnet and
testnet. Custom token programs require a caller-configured classifier that has
reviewed the actual deployment and input layout. Generic calls and bridge routes
refuse unresolved exchange instructions. Bridge support remains a separate task:
verify each route's public delivery and preserve the instruction through its
encodings, stored plans, and recovery before accepting marked addresses.

Validation covers core and integration typechecks, SDK-backed recipient tests,
wallet adapter and React forwarding, offline bridge/DEX refusals, agent/MCP
transfers, the loyalty dApp, and the end-to-end reference example. No funded
transaction is needed for these checks.
