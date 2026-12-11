// References shield-core 9fac1281216561ad68a77376abdb2192903130e6.
// Vendored from wallet-services-api df70186f, protocol v1.
// Consumer tests pin published shapes and literal cross-field timing boundaries.
import { z } from 'zod';

/**
 * Identifies the registry and observation wire protocol as version one.
 * All authority responses must declare this exact version.
 * @example
 * const version = XSTOCK_SCHEMA_VERSION
 */
export const XSTOCK_SCHEMA_VERSION = 1;
/**
 * Limits observation timestamps to five seconds ahead of the device clock.
 * Uses milliseconds; enforced again when accepted evidence is consumed.
 * @example
 * const futureAllowanceMs = XSTOCK_MAX_CLOCK_FUTURE_MS
 */
export const XSTOCK_MAX_CLOCK_FUTURE_MS = 5_000;
/**
 * Limits finalized Solana Clock lag to ninety seconds at observation.
 * Uses milliseconds to derive the cross-field protocol timestamp boundary.
 * @example
 * const clockLagMs = XSTOCK_MAX_CLOCK_AGE_MS
 */
export const XSTOCK_MAX_CLOCK_AGE_MS = 90_000;
/**
 * Caps an observation refresh deadline at ten minutes after observation.
 * Uses milliseconds; pending activation may impose an earlier deadline.
 * @example
 * const maximumTtlMs = XSTOCK_CACHE_TTL_MS
 */
export const XSTOCK_CACHE_TTL_MS = 10 * 60_000;
/**
 * Caps authority retry guidance at thirty seconds.
 * Uses milliseconds and does not extend evidence freshness.
 * @example
 * const retryCapMs = XSTOCK_RETRY_DELAY_MS
 */
export const XSTOCK_RETRY_DELAY_MS = 30_000;
/**
 * Validates finalized slot numbers without numeric coercion.
 * Accepts integer numbers from zero through Number.MAX_SAFE_INTEGER. Validation is computed without
 *   contacting a network or writing storage.
 * @example
 * const slot = xstockSlotSchema.parse(42)
 */
export const xstockSlotSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
/**
 * Validates nonnegative integer Unix timestamps in seconds.
 * Caps timestamps so conversion to milliseconds remains a safe integer. Validation is computed
 *   without contacting a network or writing storage.
 * @example
 * const seconds = xstockTimestampSchema.parse(2000000000)
 */
export const xstockTimestampSchema = xstockSlotSchema.max(
  Math.floor(Number.MAX_SAFE_INTEGER / 1000)
);
const decimal = z
  .string()
  .max(1024)
  // The first nonzero fractional digit avoids overlapping digit runs on failure.
  .regex(/^(?:[1-9]\d*(?:\.\d+)?|0\.0*[1-9]\d*)$/);
/**
 * Validates authority asset codes of at most 128 characters.
 * Requires an uppercase letter followed by uppercase letters, digits, or underscores. Validation is
 *   computed without contacting a network or writing storage.
 * @example
 * const code = xstockCodeSchema.parse('NVDAX_ALEO')
 */
export const xstockCodeSchema = z
  .string()
  .max(128)
  .regex(/^[A-Z][A-Z0-9_]*$/);
/**
 * Validates canonical Aleo program and token-index identifiers.
 * Accepts at most 256 characters and a nonnegative decimal index without leading zeros. Validation
 *   is computed without contacting a network or writing storage.
 * @example
 * const key = xstockTokenKeySchema.parse('shield_arc22_nvdax.aleo/0')
 */
export const xstockTokenKeySchema = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_]+\.aleo\/(?:0|[1-9]\d*)$/);
/**
 * Validates stable binding hashes as 64 lowercase hexadecimal characters.
 * Rejects values with a different length or alphabet. Validation is computed without contacting a
 *   network or writing storage.
 * @example
 * const id = xstockBindingIdSchema.parse('a'.repeat(64))
 */
export const xstockBindingIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

/**
 * Validates finalized multiplier evidence and cross-field timestamp limits.
 * Requires a positive decimal factor, source mint, safe-integer slot, and Unix-second deadlines.
 *   Validation is computed without contacting a network or writing storage.
 * @example
 * const result = xstockObservationSchema.safeParse(payload)
 */
export const xstockObservationSchema = z
  .object({
    sourceChain: z.literal('SOLANA'),
    sourceMint: mint,
    /** Active factor at evaluatedAt; not a guarantee about transaction execution. */
    current: decimal,
    /** Informational only; clients must refresh, never activate this value themselves. */
    pendingUpdate: z
      .object({ value: decimal, effectiveAt: xstockTimestampSchema })
      .strict()
      .nullable(),
    /** Clients must reject slots below their highest accepted slot for this source. */
    observedSlot: xstockSlotSchema,
    /** Server observation time, Unix seconds; unchanged on cache hits. */
    observedAt: xstockTimestampSchema,
    /** Verified Solana Clock at observation, Unix seconds; never extrapolated. */
    evaluatedAt: xstockTimestampSchema,
    /** Metadata refresh deadline in Unix seconds, not a transaction expiry. */
    validUntil: xstockTimestampSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.evaluatedAt > value.observedAt + XSTOCK_MAX_CLOCK_FUTURE_MS / 1000 ||
      value.evaluatedAt < value.observedAt - XSTOCK_MAX_CLOCK_AGE_MS / 1000 ||
      value.validUntil > value.observedAt + XSTOCK_CACHE_TTL_MS / 1000
    )
      context.addIssue({
        code: 'custom',
        message: 'Invalid observation timestamp relationships',
      });
  });

/**
 * Carries a finalized Solana multiplier observation in Wallet Services protocol v1.
 * Times use Unix seconds; the pending factor is informational and never activated locally.
 * @property sourceChain Finalized source chain, always SOLANA in protocol v1.
 * @property sourceMint Canonical backing mint matched to the registry binding.
 * @property current Exact positive decimal display factor active at evaluatedAt.
 * @property pendingUpdate Scheduled factor and Unix activation time, or null; never applied locally.
 * @property observedSlot Nonnegative safe-integer finalized slot used for durable ordering.
 * @property observedAt Nonnegative integer Unix seconds; unchanged on cache hits.
 * @property evaluatedAt Verified Solana Clock in nonnegative integer Unix seconds; lies between
 *   observedAt - 90 and observedAt + 5.
 * @property validUntil Nonnegative integer Unix seconds, at most observedAt + 600; not a transaction expiry.
 * @example
 * const observation: UiMultiplier = xstockObservationSchema.parse(payload)
 */
export type UiMultiplier = Readonly<z.infer<typeof xstockObservationSchema>>;

/**
 * Validates authoritative mainnet token identities and their Solana source.
 * Requires eight decimals and a mainnet-beta mint; rejects unknown fields. Validation is computed
 *   without contacting a network or writing storage.
 * @example
 * const result = xstockBindingSchema.safeParse(payload)
 */
export const xstockBindingSchema = z
  .object({
    bindingId: xstockBindingIdSchema,
    network: z.literal('mainnet'),
    tokenKey: xstockTokenKeySchema,
    aleoAssetCode: xstockCodeSchema,
    solanaAssetCode: xstockCodeSchema,
    decimals: z.literal(8),
    sourceNetwork: z.literal('mainnet-beta'),
    sourceMint: mint,
  })
  .strict();
/**
 * Binds an Aleo token identity to its finalized Solana multiplier source.
 * @property bindingId Stable authoritative identity hash.
 * @property network Aleo mainnet deployment; protocol v1 provides no testnet bindings.
 * @property tokenKey Canonical Aleo program and token index.
 * @property aleoAssetCode Aleo alias accepted by display lookups.
 * @property solanaAssetCode Solana alias sharing the same source evidence.
 * @property decimals Atomic decimal exponent, fixed to eight in protocol v1.
 * @property sourceNetwork Solana source network, mainnet-beta.
 * @property sourceMint Reviewed Solana mint supplying the multiplier.
 * @example
 * const binding: XstockBinding = xstockBindingSchema.parse(payload)
 */
export type XstockBinding = z.infer<typeof xstockBindingSchema>;

/**
 * Validates a complete registry while rejecting duplicate token identities and aliases.
 * Requires protocol version one and a registry revision; no partial registry is accepted. Validation
 *   is computed without contacting a network or writing storage.
 * @example
 * const result = xstockRegistrySchema.safeParse(payload)
 */
export const xstockRegistrySchema = z
  .object({
    schemaVersion: z.literal(XSTOCK_SCHEMA_VERSION),
    registryRevision: xstockBindingIdSchema,
    bindings: z.array(xstockBindingSchema).readonly(),
  })
  .strict()
  .superRefine((registry, context) => {
    const tokens = new Set<string>();
    const codes = new Set<string>();
    for (const [index, binding] of registry.bindings.entries()) {
      const token = `${binding.network}:${binding.tokenKey}`;
      if (tokens.has(token))
        context.addIssue({
          code: 'custom',
          message: `Duplicate token binding: ${token}`,
          path: ['bindings', index, 'tokenKey'],
        });
      tokens.add(token);
      for (const field of ['aleoAssetCode', 'solanaAssetCode'] as const) {
        const code = binding[field];
        if (codes.has(code))
          context.addIssue({
            code: 'custom',
            message: `Duplicate asset code: ${code}`,
            path: ['bindings', index, field],
          });
        codes.add(code);
      }
    }
  });
/**
 * Carries the complete authoritative registry with its content revision.
 * @property schemaVersion Wire protocol version, fixed to one.
 * @property registryRevision Authority-issued content hash for the complete registry.
 * @property bindings Immutable list of canonical token and source identities.
 * @example
 * const registry: XstockRegistry = xstockRegistrySchema.parse(payload)
 */
export type XstockRegistry = z.infer<typeof xstockRegistrySchema>;

const retryAfterMs = z.number().int().min(0).max(XSTOCK_RETRY_DELAY_MS);
/**
 * Validates ready, blocked, and unavailable source outcomes.
 * Requires evidence for ready or blocked outcomes and null evidence when unavailable. Validation is
 *   computed without contacting a network or writing storage.
 * @example
 * const result = xstockSourceOutcomeSchema.safeParse(payload)
 */
export const xstockSourceOutcomeSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('ready'),
      observation: xstockObservationSchema,
      retryAfterMs: z.literal(0),
    })
    .strict(),
  z
    .object({
      status: z.literal('blocked'),
      reason: z.literal('activation-pending'),
      observation: xstockObservationSchema,
      retryAfterMs,
    })
    .strict(),
  z
    .object({
      status: z.literal('unavailable'),
      reason: z.enum(['read-failed', 'below-floor']),
      observation: z.null(),
      retryAfterMs,
    })
    .strict(),
]);
/**
 * Distinguishes usable evidence, an issuer-update block, and unavailable source data.
 * @property status Ready, blocked, or unavailable outcome discriminator.
 * @property reason Present for blocked or unavailable results; identifies pending activation or read failure.
 * @property observation Finalized evidence for ready and blocked outcomes; null when unavailable.
 * @property retryAfterMs Retry delay in integer milliseconds from zero through 30000; ready outcomes
 *   use zero.
 * @example
 * const outcome: XstockSourceOutcome = xstockSourceOutcomeSchema.parse(payload)
 */
export type XstockSourceOutcome = z.infer<typeof xstockSourceOutcomeSchema>;

/**
 * Validates bound observations or an explicitly unsupported token lookup.
 * Checks that source evidence matches its binding mint; unsupported results carry no evidence.
 *   Validation is computed without contacting a network or writing storage.
 * @example
 * const result = xstockLookupResultSchema.safeParse(payload)
 */
export const xstockLookupResultSchema = z.union([
  z
    .object({
      binding: xstockBindingSchema,
      outcome: xstockSourceOutcomeSchema,
    })
    .strict()
    .superRefine((value, context) => {
      if (
        value.outcome.observation &&
        value.binding.sourceMint !== value.outcome.observation.sourceMint
      )
        context.addIssue({
          code: 'custom',
          message: 'Observation does not match source binding',
        });
    }),
  z
    .object({
      binding: z.null(),
      outcome: z
        .object({
          status: z.literal('unsupported'),
          reason: z.literal('unknown-binding'),
          observation: z.null(),
          retryAfterMs: z.literal(0),
        })
        .strict(),
    })
    .strict(),
]);
/**
 * Associates a source outcome with its authoritative token binding.
 * @property binding Canonical identity, or null when the lookup is unsupported.
 * @property outcome Bound source outcome or an unsupported result with null evidence.
 * @example
 * const result: XstockLookupResult = xstockLookupResultSchema.parse(payload)
 */
export type XstockLookupResult = z.infer<typeof xstockLookupResultSchema>;
/**
 * Validates display observations keyed by authority asset code.
 * Requires a registry revision and protocol version one for the complete batch. Validation is
 *   computed without contacting a network or writing storage.
 * @example
 * const result = xstockBatchSchema.safeParse(payload)
 */
export const xstockBatchSchema = z
  .object({
    schemaVersion: z.literal(XSTOCK_SCHEMA_VERSION),
    registryRevision: xstockBindingIdSchema,
    results: z.record(xstockCodeSchema, xstockLookupResultSchema),
  })
  .strict();
/**
 * Validates a fresh observation against its declared token and network.
 * Rejects a returned binding that disagrees with the response identity. Validation is computed
 *   without contacting a network or writing storage.
 * @example
 * const result = xstockFreshSchema.safeParse(payload)
 */
export const xstockFreshSchema = z
  .object({
    schemaVersion: z.literal(XSTOCK_SCHEMA_VERSION),
    registryRevision: xstockBindingIdSchema,
    network: z.enum(['mainnet', 'testnet']),
    tokenKey: xstockTokenKeySchema,
    result: xstockLookupResultSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const binding = value.result.binding;
    if (binding && (binding.network !== value.network || binding.tokenKey !== value.tokenKey))
      context.addIssue({
        code: 'custom',
        message: 'Result does not match requested token identity',
      });
  });

/**
 * Validates the registry HTTP response data envelope.
 * Rejects extra envelope fields and invalid registry entries. Validation is computed without
 *   contacting a network or writing storage.
 * @example
 * const result = xstockRegistryResponseSchema.safeParse(payload)
 */
export const xstockRegistryResponseSchema = z.object({ data: xstockRegistrySchema }).strict();
/**
 * Validates the display-observation HTTP response data envelope.
 * Rejects extra envelope fields and malformed batch outcomes. Validation is computed without
 *   contacting a network or writing storage.
 * @example
 * const result = xstockBatchResponseSchema.safeParse(payload)
 */
export const xstockBatchResponseSchema = z.object({ data: xstockBatchSchema }).strict();
/**
 * Validates the fresh-observation HTTP response data envelope.
 * Rejects extra envelope fields and inconsistent token identities. Validation is computed without
 *   contacting a network or writing storage.
 * @example
 * const result = xstockFreshResponseSchema.safeParse(payload)
 */
export const xstockFreshResponseSchema = z.object({ data: xstockFreshSchema }).strict();

/**
 * Validates identity-bound fresh-observation query strings.
 * Converts only the explicitly validated decimal slot floor to a safe integer. Validation is
 *   computed without contacting a network or writing storage.
 * @example
 * const result = xstockFreshQuerySchema.safeParse(query)
 */
export const xstockFreshQuerySchema = z
  .object({
    network: z.enum(['mainnet', 'testnet']),
    tokenKey: xstockTokenKeySchema,
    bindingId: xstockBindingIdSchema,
    minObservedSlot: z.string().regex(/^\d+$/).transform(Number).pipe(xstockSlotSchema),
  })
  .strict();
/**
 * Validates and deduplicates display asset codes from a comma-separated query.
 * Accepts one to fifty codes in at most 6500 characters; performs no network request. Validation is
 *   computed without contacting a network or writing storage.
 * @example
 * const result = xstockDisplayQuerySchema.parse({ assetCodes: 'NVDAX_ALEO,NVDAX_SOLANA' })
 */
export const xstockDisplayQuerySchema = z
  .object({
    assetCodes: z
      .string()
      .max(6500)
      .transform((csv) => csv.split(',', 51).map((code) => code.trim()))
      .pipe(z.array(xstockCodeSchema).min(1).max(50))
      .transform((codes) => [...new Set(codes)]),
  })
  .strict();
