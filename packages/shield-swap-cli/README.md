# @provablehq/shield-swap-cli

[All Veil packages](../../README.md#packages) · [Documentation](https://provablehq.github.io/veil/packages/shield-swap-cli) · [npm](https://www.npmjs.com/package/@provablehq/shield-swap-cli) · [LLM index](../../llms.txt)

The `shield-swap` command: trade on Shield Swap from a terminal. Each subcommand
does one job against a live deployment — builds a session, plans the work,
prints what happened.

This is a separate install from `@provablehq/shield-swap-sdk`, so a project that
only needs the client never pulls the command line in. Install it, then call it by
name:

```sh
npm install -g @provablehq/shield-swap-cli

shield-swap account create --storage encrypted
shield-swap setup
shield-swap pools
shield-swap swap --from USDCx --to ETH --amount 1.5 --execute
```

Or keep it in the project and go through the local bin:

```sh
npm install --save-dev @provablehq/shield-swap-cli

npx shield-swap account create --storage encrypted
npx shield-swap setup
npx shield-swap pools
```

For an existing account, use `account import --key-file <path> --storage encrypted`
in place of `account create`. On macOS, `--storage keychain` is also recommended.
See [Accounts](#accounts) for storage choices and password handling.

`npx shield-swap` runs the binary that is installed. `npx @provablehq/shield-swap-cli`
names the package instead, which sends npx to the registry: the version can change
between two commands in the same session, and it does not work offline. Prefer the
install.

`shield-swap` on its own lists the subcommands, and every subcommand takes
`--help` for its own flags.

## Version and updates

Print the installed CLI version or check for a newer stable release:

```sh
shield-swap version             # also --version or -v; works offline
shield-swap version --json
shield-swap update --check      # checks npm without installing
```

For a global npm installation, install the latest stable release with:

```sh
shield-swap update
```

The updater checks npm's configured registry and updates only the running global
npm installation. An equal or newer installed version is left in place. Both
commands work before account setup and support `--json`; they do not use trading
credentials or require `--execute`. Update failures return a nonzero exit code.

Project installs, linked source checkouts, and other package managers receive
manual update instructions. Update a project dependency from its project root
with the package manager used to install it:

```sh
npm install --save-dev @provablehq/shield-swap-cli@latest
# or: pnpm add -D @provablehq/shield-swap-cli@latest
# or: yarn add -D @provablehq/shield-swap-cli@latest
```

For a source checkout, update the checkout and rebuild if running from `dist`.
`update --check` works for all installation types and requires npm on `PATH`.

## Running it from the Veil repo

No build step. `tsx` honours the root tsconfig's `paths`, so the SDK resolves
straight to source and every run picks up edits immediately:

```sh
pnpm install
pnpm shield-swap pools
pnpm shield-swap swap --from USDCx --to ETH --amount 1.5
```

Use `pnpm -s` when parsing the output. `pnpm run` prints a two-line banner on
stdout, which is harmless for a person and fatal for `--json`:

```sh
pnpm -s shield-swap balances --json
```

Or skip the wrapper and call it directly, which has no banner:

```sh
npx tsx packages/shield-swap-cli/src/index.ts balances --json
```

To exercise the built binary as a user would get it — the shebang, the lazy
command loading, the `bin` wiring — build the package and run `dist`:

```sh
pnpm --filter @provablehq/shield-swap-cli build
node packages/shield-swap-cli/dist/index.js pools
```

`pnpm --filter @provablehq/shield-swap-cli test:package` builds the CLI and
checks its command help and SQLite storage export. Requires Node 22.13+.

State lands in `./.shield-swap/<network>/` relative to the working directory, so
running from the repo root keeps a session there. Set `SHIELD_SWAP_STATE_DIR` to
point somewhere else — worth doing if you want a scratch account separate from
the one you normally trade with. The private key is not part of that state: see
[Accounts](#accounts).

To drive the SDK directly while sharing the same state file the command line
writes, import the session helpers:

```ts
import { loadSession, formatAmount } from '@provablehq/shield-swap-cli/session'
```

Freezelist witnesses are generated automatically when a write executes. The
session's SDK generator checks the current on-chain root and reuses witnesses
while that root is unchanged. Dry runs do not generate proofs or submit. Custom
deployments can configure `shieldSwapActions({ freezelists })` in the session;
see the [proof configuration](../shield-swap/README.md#freezelist-proofs).

## Two rules that hold everywhere

**Nothing spends until you pass `--execute`.** Every write command plans the
transaction against live chain state, prints exactly what it would do, and stops.
The dry run and the real run differ only in whether a transaction follows, so a
first run is always safe and always worth doing.

**Mainnet is never implicit.** The default network is testnet. Mainnet needs
`--network mainnet` on every invocation (or `SHIELD_SWAP_NETWORK=mainnet` in the
environment), because everything downstream is per-network — the DEX API host, the
prover, the record scanner, the token registry, and the blinded identity store —
and the mainnet ones move real value. When a plan is for mainnet, the banner above
it says so.

Amounts typed through existing flags are raw token units (`--amount 1.5`), rendered
with each token's decimals. For xStocks these exclude the UI multiplier. Atomic
units stay inside the SDK where they belong. `--json` prints one machine-readable object and silences everything else,
so an agent or a pipeline can drive the same command a person uses.

## What each command needs

Every trading command loads the session from `./.shield-swap/<network>/state.json`
and the signing key from the [account](#accounts) that file records, which
means all of them need `setup` to have run once. "Funds" below means a private
balance: private records are what pay for trades and deposits, and a public
balance cannot be traded from. Transaction fees are paid by the delegated prover's
FeeMaster account by default, so a faucet-funded account needs no public credits
(set `SHIELD_SWAP_FEE_MASTER=0` when the account should pay its own).

| Command | What it does | Needs |
| --- | --- | --- |
| `account` | Creates, imports, shows, protects, exports, or migrates the stored Aleo account. Contacts no network. | Nothing |
| `setup` | Sets up all credentials Shield Swap requires, idempotently: the account, DEX authentication, Provable API credentials, invite-code redemption, API token, testnet airdrop. | Nothing (an invite code when access is locked; a key file for a returning account) |
| `redeem` | Redeems a referral code, or gets/creates the account's shareable code with `--generate`. | Session; referral code when redeeming |
| `pools` | Lists pools from the API and joins each with chain state, so the tradeable flag and the depth come from the mappings rather than the index. | Session |
| `shares` | Converts xStock shares to a raw debit, or raw atomic units to shares; submits nothing. | Session, `SHIELD_SWAP_XSTOCK_API_URL`, Node 22.13+ |
| `balances` | Private and public holdings per token, reconciled against the registry. | Session, record access |
| `inventory` | Inspect, plan, rebalance, or maintain spendable records; report pending operations. | Account, record access, Node 22.13+ |
| `positions` | Every liquidity position the account holds, with its range, its backing amounts, and the fees earned that a collect would pay. | Session, record access |
| `swap` | Sells one token for another, single hop or routed, then claims the output. | Funds in the token being sold |
| `swap-concurrent` | Makes multiple swaps concurrently, one per token sold, planned before any is submitted. | Funds in each token being sold |
| `history` | Swap history and the status of each swap, claiming what is still waiting; rebuilds a lost identity store from chain history. | Session (claiming needs the prover) |
| `mint` | Opens a position: aligns a percentage range to the pool's tick spacing and deposits what the range consumes. | Funds on **both** sides of the pool |
| `liquidity` | Adds to an open position, or removes liquidity and books it as owed. | A position; funds on both sides to add |
| `rebalance` | Move a whole position to a new range with exact amounts, exact liquidity, or execution-time token budgets. | Account, position, raw token bounds |
| `collect` | Sweeps what a position is owed into records, and with `--close` burns the drained position. | A position with something owed |
| `liquidity-e2e` | The whole lifecycle in one run — mint, increase, decrease, collect, burn — with the waits each step needs. | Funds on both sides of the pool |

"Record access" means the hosted record scanner, which `setup` configures with
the Provable API credentials it registers. Reads that touch only mappings
(`pools`) work without it.

## Accounts

Save an Aleo account once to use the same address across Shield Swap commands
and Veil scripts without passing its private key on every run. Import an
existing key or recovery phrase to continue using that account and its funds.
Create a new account when a separate address is needed.

Accounts are stored by name in `~/.aleo/accounts/<name>.json` through the
[Veil account keystore](../provable-sdk/README.md#account-keystore). The name
selects the account; the storage option determines how its private key is kept.

### Choose how to protect the key

**Use Keychain storage on macOS or encrypted storage to protect a saved key.**
Plaintext is the default when `--storage` is omitted, so select one of these
options explicitly when creating or importing an account.

| Storage | Where the private key is kept | What that means for using or backing up the account |
| --- | --- | --- |
| `keychain` | In the macOS Keychain. The account file contains a reference to it. | Recommended on macOS. The account file alone cannot restore the key on another machine; keep a separate key or recovery phrase backup. |
| `encrypted` | Encrypted with a password inside the account file. | Recommended when the key should remain in a file. Restoring from a copy of the file also requires the password. |
| `plaintext` | As readable text inside the account file. | Anyone who can read the file can use the account. File permissions restrict local access but do not encrypt copied files or backups. |

The account's address remains readable with all three options. Encryption
protects the private key. Plaintext is suitable for disposable test accounts
whose keys do not need to remain secret.

For a new account, create it with protected storage, then prepare it for trading:

```sh
shield-swap account create --name trading --storage encrypted
shield-swap setup --name trading
```

For an existing account, replace the first command with an import:

```sh
shield-swap account import --name trading --key-file key.txt --storage encrypted
```

On macOS, `--storage keychain` can replace `--storage encrypted` in either
command. Import does not delete the source file; a readable key left in
`key.txt` still needs protection.

An encrypted account needs its password when a command loads the key. Enter
it at the hidden prompt or supply it through `ALEO_ACCOUNT_PASSWORD`. On
macOS, `--save-password` can keep the password in the Keychain for subsequent
runs. An unattended job needs the environment variable or a saved password
because it cannot answer a prompt.

### Protect an account already saved in plaintext

Change the storage without changing the address or moving funds:

```sh
shield-swap account protect --name trading --storage encrypted
```

Use `--storage keychain` on macOS to move the key into the Keychain instead.
The command updates the account file; plaintext copies in other files or
backups remain unchanged. If the key is still in `state.json`, migrate it with
`shield-swap account migrate --storage encrypted --remove-legacy-key` to save
it in an encrypted account file and remove the source copy.

Setup's `--new` and `--private-key-file` options create plaintext account files.
For protected storage from the start, use `account create` or `account import`
as shown above. `setup` stops with `NEEDS_CONFIG_DECISION` (exit 2) when no key
is available and `--new` is absent.

### Select the account for a session

Use `setup --name <name>` to select a saved account. Otherwise, the account
name comes from `ALEO_ACCOUNT`, then the name recorded in `state.json`, then
`default`. The `account` commands use `--name`, then `ALEO_ACCOUNT`, then
`default`; they do not read the session's saved name. `ALEO_ACCOUNTS_DIR`
selects an accounts directory other than `~/.aleo/accounts`.

An account can be used on testnet and mainnet. Create separate named accounts
when the two networks should use different keys. A second account on the same
network also needs a separate session directory (`SHIELD_SWAP_STATE_DIR`).

Trading sessions look for the signing key in this order:

1. `ALEO_PRIVATE_KEY`, then its alias `SHIELD_SWAP_PRIVATE_KEY`.
2. The file named by `ALEO_PRIVATE_KEY_FILE`, then its alias
   `SHIELD_SWAP_PRIVATE_KEY_FILE`: a text file holding only the key.
3. The account file, `~/.aleo/accounts/<name>.json`.
4. A key stored directly in `state.json`.

A key from the environment is used for that run and is never written to disk.
A variable that is set but empty is an error, and so are two variables that
hold different keys. The resolved key MUST derive the address recorded in
`state.json`: a mismatch stops the command and names both addresses.

### `shield-swap account`

```sh
shield-swap account create --storage encrypted
shield-swap account create --mnemonic --storage encrypted
shield-swap account import --key-file key.txt --storage encrypted
shield-swap account import --mnemonic-file phrase.txt --index 0 --storage encrypted
shield-swap account show --json                   # Inspect account details without displaying the key.
shield-swap account protect --storage encrypted   # Encrypt the stored key with a password.
shield-swap account export                        # Display the key after terminal confirmation.
shield-swap account migrate --storage encrypted --remove-legacy-key
```

| Command | Effect |
| --- | --- |
| `create` | Generates a key and stores it. With `--mnemonic`, the key is the first account of a new 12-word recovery phrase on the standard path; the phrase is printed once and stored nowhere. |
| `import` | Stores an existing key. Sources, in order: `--key-file` or `--mnemonic-file`, then the key variables above, then a hidden prompt. Text from the prompt that starts with `APrivateKey1` is a key; anything else is taken as a recovery phrase. Only the derived key is stored, never the phrase. |
| `show` | Prints the address, the account name, the storage type and the path. Reads only the account file. |
| `protect` | Changes how the key is stored. Requires `--storage`, unless `--forget-password` is given alone. |
| `export` | Prints the private key after a confirmation. |
| `migrate` | Copies the key of a legacy `state.json` or `profile.json` into an account file. |

| Flag | Commands | Meaning |
| --- | --- | --- |
| `--name <name>` | all | Account name. Defaults to `ALEO_ACCOUNT`, then `default`. |
| `--dir <path>` | all | Accounts directory. Defaults to `ALEO_ACCOUNTS_DIR`, then `~/.aleo/accounts`. |
| `--json` | all | One machine-readable object on standard output. |
| `--storage <type>` | `create`, `import`, `protect`, `migrate` | Prefer `keychain` (macOS) or `encrypted`. `plaintext` is the default for creation, import, and migration; `protect` requires a selection unless only removing a saved password. `none` on `create` and `import` records only the address and requires an external key on each run. |
| `--save-password` | `create`, `import`, `protect`, `migrate` | Also saves the password of an encrypted account in the macOS Keychain. |
| `--forget-password` | `protect` | Removes a saved password from the macOS Keychain. |
| `--mnemonic` | `create` | Derives the key from a new recovery phrase. |
| `--key-file <path>` | `import` | Text file holding the key. |
| `--mnemonic-file <path>` | `import` | Text file holding a recovery phrase. |
| `--index <n>` | `import` | Account index for a phrase. Defaults to 0. |
| `--derivation <id>` | `import` | `standard` (the default) or `legacy`. |
| `--from <path>` | `migrate` | The legacy file. Defaults to the `state.json` of the selected network. |
| `--network <network>` | `migrate` | Selects that `state.json`: `testnet` (the default) or `mainnet`. |
| `--remove-legacy-key` | `migrate` | Strips the key from the legacy file after the new account file is read back. |

Passwords are never command-line arguments. Use the hidden prompt,
`ALEO_ACCOUNT_PASSWORD`, or a password saved in the macOS Keychain.

`export`, `create --storage none` and `create --mnemonic` show a secret. They
run only with a terminal on standard input, output and error, and they refuse
`--json`, both with `TERMINAL_REQUIRED`. An agent MUST NOT run them. Plain
`create` prints nothing secret and works without a terminal.

`protect --storage encrypted` on an account that is already encrypted sets a
new password, taken from the prompt only. `protect --forget-password` alone
removes the saved password and keeps the password itself. The keystore drops a
saved password by encrypting the account again, so the command needs the
current password, from `ALEO_ACCOUNT_PASSWORD` or a hidden prompt, and the
account file gets a new salt. After a change to `keychain` or `encrypted`,
`protect` warns when a plaintext copy of the same key remains in the current
state directory or in `~/.shield-swap/profile.json`. It reads those files and
changes nothing; state kept in other directories is not checked.

When the migrated file is one of this command line's own state files, `migrate`
also records the account name in it. A state or profile file elsewhere, such
as another project's `state.json`, is left as it is until `--remove-legacy-key`
strips its key; the command then records the account name in it too, so that
project still finds the account. Without `--remove-legacy-key` the legacy
file keeps its key, and the command says so.

Output and exit codes:

- A result is one line for a person, or with `--json` the object
  `{"name":…,"address":…,"storage":…,"path":…}`.
- An error is `<CODE>: <message>` on standard error, or with `--json` the
  object `{"error":{"code":…,"message":…}}` on standard output. The codes are
  those of the keystore's `KeystoreError`.
- Exit 0 means done and 1 means failed. Exit 2 means a person is needed:
  `ACCOUNT_NOT_FOUND`, `KEY_NOT_STORED`, `PASSWORD_REQUIRED` or
  `TERMINAL_REQUIRED`. Exit 64 is a usage error, reported with the usage text
  on standard error.

### State written by an earlier version

A `state.json` that already holds a `privateKey` keeps working with no action.
Each run that reads the key from it prints one line on standard error pointing
at `shield-swap account migrate`. To move the key into an account file and
strip it from the state:

```sh
shield-swap account migrate --storage encrypted --remove-legacy-key
shield-swap account migrate --network mainnet --name mainnet --storage encrypted --remove-legacy-key
```

Three behaviours differ from earlier versions:

- A key supplied through `SHIELD_SWAP_PRIVATE_KEY` or
  `SHIELD_SWAP_PRIVATE_KEY_FILE` is no longer copied into `state.json`. A setup
  that relied on the copy needs the variable on every run, or one
  `shield-swap account import` to store the key.
- The variable now comes before the key file. With both set to different keys
  the command stops instead of picking one.
- A `state.json` written by this version holds no `privateKey`, so an earlier
  version of the command reports no session for it.

## Redeeming or generating a referral code

For an account already saved by `setup`, preview and redeem a referral code:

```sh
shield-swap redeem --code REF123
shield-swap redeem --code REF123 --execute
shield-swap redeem --network mainnet --code REF123 --execute --json
```

`--code` is required for redemption. Redemption authenticates with the saved account, unlocks
the gated DEX API endpoints, and records access in that network's state file.
It spends no funds and requests no airdrop. The API reports invalid or already-used
codes as errors. Without `--execute`, the command only previews the account and
code; it does not check whether the code is valid.

If `setup` stopped because an invite code was missing, it has already saved the
account. Run `redeem` to unlock access, then re-run `setup` to finish the remaining
setup steps.

To generate a code to share, use `--generate` instead of `--code`:

```sh
shield-swap redeem --generate
shield-swap redeem --generate --execute --json
```

The server creates a personal code when issuance is enabled, or returns the
account's existing code. Generation requires `--execute` and does not redeem a
code or change the account's access grant. `--generate` and `--code` MUST NOT be
combined. If no code can be issued, the command reports an error.

## A suggested order

1. **Create or import a protected [account](#accounts), then run `shield-swap setup`.**
   Setup prepares API access and, on testnet, requests funds for an empty account.
   Prefer `--storage keychain` on macOS or `--storage encrypted` when saving the key.
2. **`shield-swap balances`** — confirm what arrived. Nothing below works until
   this shows a private balance.
3. **`shield-swap pools`** — see what can be traded and how deep it is. Note the
   pool keys and symbols you care about.
4. **`shield-swap swap --from … --to … --amount …`** — no `--execute` first, then
   with it. A swap is two transactions and this does both, so the proceeds arrive
   in the same run.
5. **`shield-swap history`** — after any trading session. It reads the chain
   rather than local bookkeeping, so an entry appears exactly when a claim would
   succeed.
6. **`shield-swap mint --pair … --percent …`** — become the market instead of
   trading against it. Read the plan carefully: the range, and how much of each
   side the range actually consumes.
7. **`shield-swap positions`** — watch what the position holds and earns.
8. **`shield-swap liquidity --position … --increase|--decrease`** — top it up, or
   take part of it back out. A decrease books the proceeds; it does not pay them
   out.
9. **`shield-swap collect`** — sweep the earnings, and `--close` to burn a
   position you are finished with.

`shield-swap liquidity-e2e` walks steps 6 through 9 in one go. It is the fastest
way to prove a funded account works end to end against a live deployment, and the
place to look for how the waiting between dependent transactions has to be done.

## Two kinds of lag worth knowing about

Both bite when one transaction is built from the result of the last one, which is
most of the liquidity flow.

Mapping writes propagate to reads asynchronously, so a read taken straight after a
confirmed transaction can still show the previous state. Every command that needs
its own write back polls for it.

The record scanner lags further, and its failure mode is quieter. Each liquidity
write spends the position record and issues a new one; a transaction built on the
spent record carries a serial number the chain has already consumed, so the node
drops it at verification. It never reaches a block, and the only symptom is a
confirmation wait against a transaction nothing has heard of. Checking that a
record exists is not enough — the spent one satisfies that too — so the commands
wait for the record's tag to change.

## Keeping state safe

`./.shield-swap/<network>/state.json` holds the account's address, the name of
its account file and the DEX credentials, written with mode 0600. Add
`.shield-swap/` to `.gitignore` all the same: the API token is a credential, and
a state file from an earlier version still holds a private key until
`shield-swap account migrate --remove-legacy-key` strips it. Set
`SHIELD_SWAP_STATE_DIR` to keep the state somewhere else.

Protect saved keys with Keychain or encrypted storage as described in
[Choose how to protect the key](#choose-how-to-protect-the-key). A plaintext
account file contains a usable private key. Changing its storage does not
protect plaintext copies already present in backups or other files.

The state is not shared between testnet and mainnet — not the API grant, and
above all not the blinded identity store, whose reservations are only meaningful
against the chain they were checked on.

`swap` and `swap-concurrent` obtain API-backed quotes and pass them directly to
execution. The printed minimum is the submitted minimum, for 1–3-hop routes.
Missing output estimates and expired quotes fail before submission; rerun to
obtain fresh terms. Quote lifetime is 60 seconds from the request start.

### Freezelist proofs

The CLI signs locally and cannot resolve wallet-derived freezelist requests.
SDK applications using a connected wallet can opt in with
[`walletFreezelistProofProvider`](../shield-swap/README.md#wallet-derived-freezelist-proofs).
Existing CLI commands keep literal proof behavior. Populated compliance lists
require a concrete proof provider in a customized SDK client; the all-zero
legacy witness is not a general exclusion proof. Collection forwards the
position's withdrawal address as the proof subject.

## Record inventory management

`shield-swap inventory` inspects records, plans joins and splits, and maintains
record counts and amounts for native credits, ARC20, ARC22, or custom assets.
It finds the key as every command does (see [Accounts](#accounts)), after the
variable named by `privateKeyEnv`. These commands require Node 22.13+ and do not
need DEX authentication.

```sh
shield-swap inventory inspect --asset credits.aleo
shield-swap inventory plan --asset credits.aleo --records 4 --json
shield-swap inventory rebalance --asset credits.aleo --records 4 --execute
shield-swap inventory run --config inventory.json --execute
shield-swap inventory status --json
```

`rebalance` and `run` only print plans without `--execute`. See the
[inventory configuration and recovery reference](INVENTORY.md) for policies,
fee limits, and continuous operation, and the
[record inventory guide](../../site/docs/guides/record-inventory.md) for SDK use.

Set `VEIL_INVENTORY_DB` to the journal path used by `shield-swap inventory run`
so trading and maintenance cannot reserve the same explicit record inputs.
The trading session enables `recordManagement: { enabled: true, store, chainId }`
when it creates the client. The SQLite store is also available to applications
from `@provablehq/shield-swap-cli/storage`. Automatic swap selection then tries
another covering record if maintenance reserves its first choice before proving.
The `swap-concurrent` command retains its one-leg-per-input-token limit; SDK
scripts can submit same-token swaps with enough covering records and a shared
blinded identity store.

Without the environment variable, trading commands keep record coordination
disabled and open no inventory journal. Inventory commands explicitly enable
coordination and default to `.veil/inventory.sqlite`. Keep this file across
restarts so pending transactions can be reconciled.

### Rebalance a position

Choose `exact-amounts`, `to-liquidity`, or `from-amounts`. The first quotes exact
recovery, deposits, funding, and refunds for `--liquidity-target`; the second fixes
liquidity while allowing bounded token costs; the third determines liquidity at
execution. Flexible calls require a deployment supporting flexible rebalance.

```sh
shield-swap rebalance exact-amounts --pool <poolKey> --position <tokenId> --tick-lower=-400 --tick-upper=400 --liquidity-target 1000000
shield-swap rebalance to-liquidity --pool <poolKey> --position <tokenId> --tick-lower=-400 --tick-upper=400 --liquidity-target 1000000 --amount0-desired 50000 --amount1-desired 50000
shield-swap rebalance from-amounts --pool <poolKey> --position <tokenId> --tick-lower=-400 --tick-upper=400 --amount0-desired 50000 --amount1-desired 50000 --amount0-min 10000 --amount1-min 10000 --json
```

These commands only print plans. Add `--execute` to submit. All amounts are raw
integer token units in the pool's on-chain token0/token1 order; the plan names
both tokens. For flexible calls, `--funded0/1` and `--refund0/1` specify fixed
transfers and default to zero. Unused tokens remain collectible on the successor.
Omitted token minimums default to zero; supply minimums to constrain consumption.
The entire old position closes, its owner and withdrawal address carry over,
and no token swap occurs. The from-amounts liquidity preview is an estimate.

## xStock shares

Existing amount flags and JSON balances keep their raw units, including liquidity,
rebalance, collect, concurrent swaps, and inventory commands. A raw token unit is
not necessarily a displayed share. The multiplier changes displayed shares without
changing the atomic units held in a record, bridge message, or AMM position.

Set `SHIELD_SWAP_XSTOCK_API_URL` to the trusted Wallet Services origin implementing
`/common/xstocks/registry`, `/observations`, and `/observation` protocol v1. There is
no inferred authority or fallback factor. Explicit CLI share commands require Node 22.13+
for transactional evidence storage. Only registered identities support shares;
the current authority registers mainnet xStocks.

```sh
shield-swap balances --network mainnet --token NVDAx --shares
shield-swap shares --network mainnet --token NVDAx --shares 1 --json
shield-swap shares --network mainnet --token NVDAx --raw 100000000 --json
shield-swap swap --network mainnet --from NVDAx --to USDCx --amount-shares 1
```

`swap --amount-shares` is mutually exclusive with `--amount` and `--amount-raw`.
It shows the requested shares, the shares represented by the rounded debit, and
the raw debit. Without `--execute` it prepares a quote and submits nothing. With
`--execute` the SDK re-checks fresh evidence before proving and again before local
broadcast, and the CLI re-reads the private balance at both points. A changed factor
or debit, or a balance that no longer covers the debit, stops the swap and requires
another quote and review. Pending
issuer updates, expired or unavailable evidence, insufficient funds, and regressed
slots stop the operation. A quote expiry is not an execution-enforced issuer-update
expiry.

The `shares` command is a conversion and review tool for raw-unit workflows, including
liquidity commands. Its output is not a signing authorization. Copying the raw amount
into another command fixes that raw debit; it does not preserve an ongoing share intent.

Evidence lives in `<SHIELD_SWAP_STATE_DIR>/xstocks/evidence.sqlite` (default
`.shield-swap/xstocks/evidence.sqlite`), keyed by source network and mint across
accounts. SQLite serializes read/reduce/write transactions across processes and
commits with full synchronization. Do not clear or restore older evidence on
logout or account changes.

Existing per-source JSON evidence is imported on first access without changing
its generation, revision, accepted slot, or blocked status. Stop older CLI processes
before migrating. A legacy `.lock` file blocks import; confirm its writer is stopped
before removing that stale lock. Keep the legacy files until migration is complete;
new commands use the database once a source has been imported. SQLite itself handles
writer locks and releases them when a process exits.

Share metadata is trusted authority data, not a consensus-backed price or a guarantee
of the factor at transaction execution.
