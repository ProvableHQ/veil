// References shield-core 9fac1281216561ad68a77376abdb2192903130e6.
// Vendored from wallet-services-api df70186f, protocol v1.
// Consumer tests pin published shapes and literal cross-field timing boundaries.
import { z } from 'zod';

/** Wire contract shared by the registry, reader, and wallet consumers. */
export const XSTOCK_SCHEMA_VERSION = 1;
/** Pins the protocol observation timing bound or schema version. */
export const XSTOCK_MAX_CLOCK_FUTURE_MS = 5_000;
/** Pins the protocol observation timing bound or schema version. */
export const XSTOCK_MAX_CLOCK_AGE_MS = 90_000;
/** Pins the protocol observation timing bound or schema version. */
export const XSTOCK_CACHE_TTL_MS = 10 * 60_000;
/** Pins the protocol observation timing bound or schema version. */
export const XSTOCK_RETRY_DELAY_MS = 30_000;
/** Validates the protocol v1 xStock Slot payload without implicit coercion. */
export const xstockSlotSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
/** Validates the protocol v1 xStock Timestamp payload without implicit coercion. */
export const xstockTimestampSchema = xstockSlotSchema.max(
  Math.floor(Number.MAX_SAFE_INTEGER / 1000)
);
const decimal = z
  .string()
  .max(1024)
  // The first nonzero fractional digit avoids overlapping digit runs on failure.
  .regex(/^(?:[1-9]\d*(?:\.\d+)?|0\.0*[1-9]\d*)$/);
/** Validates the protocol v1 xStock Code payload without implicit coercion. */
export const xstockCodeSchema = z
  .string()
  .max(128)
  .regex(/^[A-Z][A-Z0-9_]*$/);
/** Validates the protocol v1 xStock TokenKey payload without implicit coercion. */
export const xstockTokenKeySchema = z
  .string()
  .max(256)
  .regex(/^[a-z0-9_]+\.aleo\/(?:0|[1-9]\d*)$/);
/** Validates the protocol v1 xStock BindingId payload without implicit coercion. */
export const xstockBindingIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

/** Validates the protocol v1 xStock Observation payload without implicit coercion. */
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

/** Validates the protocol v1 xStock Binding payload without implicit coercion. */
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
 */
export type XstockBinding = z.infer<typeof xstockBindingSchema>;

/** Validates the protocol v1 xStock Registry payload without implicit coercion. */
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
/** Carries the validated protocol v1 response shape inferred from its runtime schema. */
export type XstockRegistry = z.infer<typeof xstockRegistrySchema>;

const retryAfterMs = z.number().int().min(0).max(XSTOCK_RETRY_DELAY_MS);
/** Validates the protocol v1 xStock SourceOutcome payload without implicit coercion. */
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
/** Carries the validated protocol v1 response shape inferred from its runtime schema. */
export type XstockSourceOutcome = z.infer<typeof xstockSourceOutcomeSchema>;

/** Validates the protocol v1 xStock LookupResult payload without implicit coercion. */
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
/** Carries the validated protocol v1 response shape inferred from its runtime schema. */
export type XstockLookupResult = z.infer<typeof xstockLookupResultSchema>;
/** Validates the protocol v1 xStock Batch payload without implicit coercion. */
export const xstockBatchSchema = z
  .object({
    schemaVersion: z.literal(XSTOCK_SCHEMA_VERSION),
    registryRevision: xstockBindingIdSchema,
    results: z.record(xstockCodeSchema, xstockLookupResultSchema),
  })
  .strict();
/** Validates the protocol v1 xStock Fresh payload without implicit coercion. */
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

/** Validates the protocol v1 xStock RegistryResponse payload without implicit coercion. */
export const xstockRegistryResponseSchema = z.object({ data: xstockRegistrySchema }).strict();
/** Validates the protocol v1 xStock BatchResponse payload without implicit coercion. */
export const xstockBatchResponseSchema = z.object({ data: xstockBatchSchema }).strict();
/** Validates the protocol v1 xStock FreshResponse payload without implicit coercion. */
export const xstockFreshResponseSchema = z.object({ data: xstockFreshSchema }).strict();

/** Query inputs stay strings until validated; no implicit boolean/number conversion. */
export const xstockFreshQuerySchema = z
  .object({
    network: z.enum(['mainnet', 'testnet']),
    tokenKey: xstockTokenKeySchema,
    bindingId: xstockBindingIdSchema,
    minObservedSlot: z.string().regex(/^\d+$/).transform(Number).pipe(xstockSlotSchema),
  })
  .strict();
/** Validates the protocol v1 xStock DisplayQuery payload without implicit coercion. */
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
