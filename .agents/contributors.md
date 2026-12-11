# Veil Contributor Constraints

Constraints for **contributing to** the Veil monorepo (`@provablehq/veil-*` packages) —
changing the SDK, not using it. They bind on every contribution, human or agent.
They are rules, not suggestions.

If you only want to *use* Veil in your own project, you do not need this file —
see the README and the documentation site under `site/`.

## Documentation

- Every public class, function, and exported symbol has a JSDoc comment.
- The first line is a one-sentence summary led by a present-tense verb ("Builds a
  deployment transaction"). Tooling shows the first paragraph, so do not bury the
  summary, and do not open with "This function is designed to…".
- Give one or two sentences of context: what it does and when it applies.
- Write comments in the third person or the imperative — never "you", "we", or
  "I". Name the actor ("the caller", "a developer", "the wallet") or drop it.
  Do not write "reach for"; say when the symbol applies ("Applies when…",
  "Use for…", "Suited to…") or state the discriminating fact.
- Document every `@param`, `@returns`, and `@throws` by its consequence, not by
  restating its name. `options — The options for the transaction` is a failure.
- Do not repeat TypeScript types in tags. The signature already carries them;
  write `@param to …`, not `@param {string} to …`. Repeated types drift.
- State the default for every optional parameter if a default applies. Concisely state the case for when one would choose to use it.
  (`@param fee Optional fee in microcredits. Defaults to 0.`).
- Document units, widths, and bounds: microcredits rather than credits where applicable, valid
  ranges, and the numeric width (`number` for u64 and smaller, `bigint` for u128
  and larger).
- Note side effects: whether the call hits the network, signs, proves on the
  caller's device, or only computes a result without contacting another system.
- Document object-type fields with `@property` tags on the type's docblock, not
  with inline per-field comments.
- Include an `@example` that compiles in context.
- `@deprecated` carries a migration path — say what to use instead and when it is
  removed, never just "do not use".
- In prose docs, state facts plainly, anchor unfamiliar concepts to known ones,
  explain why and when, address "a developer" or "the caller", and give hard
  rules emphasis (MUST / Do not).
- Do not write: (A) filler or throat-clearing, (B) restatements of the
  signature, (C) hype adjectives ("powerful", "seamless", "robust", "simply",
  "just"), (D) hedging or statements of the obvious ("it's important to note").
- Write concise, clear comments inside function/closure bodies explaining what blocks of code do.

See `.agents/voice.md` for verbatim good and bad examples.

## Veil is an interface

`@provablehq/veil-core` defines capabilities as interfaces. Concrete platform bindings stay
behind those interfaces and stay optional and configurable. Do not hardcode one
platform into core action logic.

- **Network.** Chain access goes through a `transport`. Do not hardcode the
  Provable RPC URL or assume a network (testnet/mainnet) in core.
- **Wallet / signer.** Actions take an abstract `account`. Do not bake Shield- or
  Leo-wallet specifics into core.
- **Runtime.** Core stays node/browser/React Native agnostic. No `window`, `fs`,
  or environment-specific globals in core.
- **Framework.** React and any UI framework stay in `@provablehq/veil-aleo-react-hooks`. Core never
  imports or assumes a framework.
- **Configuration shape.** When platform-agnosticism needs extra parameters or
  objects, express them as viem-shaped configuration — options objects, client,
  transport, and account config passed at construction, the `extend()` pattern —
  with sensible defaults. Do not bolt bespoke positional arguments onto
  functions. The common path stays clean; platform knobs live in the config
  object.

Before changing core, check: does this import a runtime global? assume a specific
wallet or wallet-calling mechanism? make a native binary mandatory? add a
positional parameter where a viem-style config object belongs?

## The action model

Every package exposes its operations the way `@provablehq/veil-core` does. A
contribution that adds a capability MUST follow this shape, including one
ported from another codebase.

- **Operations are actions.** An action is an exported function that takes
  `(client, params)` and returns a result. Each action lives in its own file
  under `src/actions/`, with a `<Name>Parameters` type and, when the result is
  not a named type, a `<Name>ReturnType`.
- **No classes in a package's public API.** Do not export a stateful class with
  methods (`new FooClient(config).bar()`). Error classes are the exception.
- **A decorator binds the actions.** Each package exports one
  `<name>Actions(config)` function for `client.extend()`. The decorator holds
  the configuration and any shared state (stores, caches, HTTP wiring) and
  injects it into each action's `params`. An action called without the
  decorator accepts the same wiring as an explicit parameter.
- **The network comes from the client.** Read it from
  `client.transport.config.network`. Do not take `network` as a parameter that
  could disagree with the client.
- **Values carried between calls are plain data.** A result that a later action
  consumes (a quote, a plan, a multiplier reading) is a serializable object
  with no methods, no hidden references, and no class identity. The consuming
  action validates it again; it does not trust that the object is unmodified.
- **Encapsulate the lifecycle, not the steps.** When a capability needs a check
  before signing or before broadcast, the action that signs performs it. Do not
  hand the caller a `revalidate()` to remember. Expose the individual steps as
  their own actions for callers composing a custom flow.
- **Pure math is a utility.** Conversion and formatting that contact nothing
  live in `src/utils/` as plain functions and accept caller-supplied inputs, so
  a caller can compute a value without the client.

Before adding an export, check: is it a class with methods? does it take a
network the client already knows? does its result need a method call to stay
valid? does the caller have to remember a step for the result to be safe?

## Where exchange-specific code lives

Do not create a new package for one instrument, issuer, or venue feature.

- Actions and math that are specific to an exchange or an issuer, and that more
  than one package needs, go in `@provablehq/dex-utils` under a folder for the
  domain (`src/xstock/`, and later `src/perps/`). Each folder ships as its own
  subpath export (`@provablehq/dex-utils/xstock`) and follows the action model
  above: `actions/`, `decorators/`, `utils/`, `internal/`.
- `@provablehq/dex-utils` depends only on `@provablehq/veil-core`. It MUST NOT
  import `@provablehq/shield-swap-sdk` or `@provablehq/aleo-bridge-sdk`, and
  those two MUST NOT depend on each other.
- A consuming SDK builds its own actions on the shared ones and adds only what
  is specific to it. Shield Swap's `quote` and `swap` and the bridge's
  `prepareShareTransfer` and `execute` call `xstockSharesToToken` and
  `recheckXstockSharesOnBroadcast`, then apply their own token or asset identity check. Do
  not copy a shared lifecycle into a consumer.
- Vendored protocol schemas and adapted third-party logic stay in the domain's
  `internal/` folder, with the source commit recorded in the domain's README.
- A new package needs sign-off under the repo-wide rules below. State why a
  `dex-utils` domain folder or an existing package does not fit.

## Repo-wide rules

- **Stop and get sign-off before changing a shared `core` interface or type, or
  before breaking backwards compatibility.** State what you want to change, which
  dependent packages and examples are affected, why it is necessary, and why
  there is no backward-compatible alternative. Then wait for approval. Do not
  proceed silently.
- Do not modify `@provablehq/veil-core` or another package you depend on just to make your
  own package work. Surface it and justify it first.
- When you change a feature an example depends on, update the example in the same
  change. (`examples/e2e-demo.ts` and `apps/loyalty-dapp/` are required to stay
  in sync — see `CLAUDE.md`.)
- When you change something dependent packages rely on, update those dependents
  in the same change.
- When you change a `core` type, update every package that depends on that type.
- Avoid breaking backwards compatibility unless necessary. When it is necessary,
  declare the intent and the migration as part of the sign-off above.

## Code review effort

- Pre-commit review runs at low effort only: `/code-review low`. Do not run
  `medium` or higher, and do not fan out parallel review agents (including the
  multi-agent `/simplify` pass) unless the user explicitly asks for that scale.
- Address the findings, then commit. One cheap review is the bar; expensive
  review sweeps are not.

## Commits

- Prefix every commit subject with a bracketed, capitalized type: `[Fix]`,
  `[Feat]`, `[Chore]`, `[Docs]`, `[Refactor]`, `[Test]`. Do NOT use the
  `fix:` / `feat:` / `chore:` colon style.
- Follow the prefix with a concise, imperative summary
  (`[Feat] Add delegated proving to the wallet client`).
- Do not add `Co-Authored-By` lines or any AI attribution to commits, PRs, or
  code.
