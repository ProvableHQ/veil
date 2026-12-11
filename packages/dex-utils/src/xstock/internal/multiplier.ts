import { z } from 'zod'
import {
  xstockBindingIdSchema, xstockObservationSchema, xstockSlotSchema, xstockTokenKeySchema,
  type UiMultiplier, type XstockBinding,
} from './protocol.js'
import { XstockReadError } from '../errors.js'
import type { XstockMultiplier } from '../types.js'

const identitySchema = z.object({
  network: z.literal('mainnet'),
  token: xstockTokenKeySchema,
  bindingId: xstockBindingIdSchema,
  decimals: z.literal(8),
  generation: xstockSlotSchema,
})

/** Flattens an accepted binding and observation into the public plain-data reading. */
export function toMultiplier(binding: Readonly<XstockBinding>, observation: UiMultiplier, generation: number): XstockMultiplier {
  return Object.freeze({
    network: binding.network,
    token: binding.tokenKey,
    bindingId: binding.bindingId,
    decimals: binding.decimals,
    sourceMint: binding.sourceMint,
    value: observation.current,
    pendingUpdate: observation.pendingUpdate ? Object.freeze({ ...observation.pendingUpdate }) : null,
    observedSlot: observation.observedSlot,
    observedAt: observation.observedAt,
    evaluatedAt: observation.evaluatedAt,
    validUntil: observation.validUntil,
    generation,
  })
}

/**
 * Validates a reading that may have crossed a process or storage boundary.
 * Checks structure and timestamp relationships only; usability at a given time is separate.
 */
export function parseMultiplier(value: unknown): XstockMultiplier {
  const candidate = value as XstockMultiplier
  const identity = identitySchema.safeParse({
    network: candidate?.network, token: candidate?.token, bindingId: candidate?.bindingId,
    decimals: candidate?.decimals, generation: candidate?.generation,
  })
  const observation = xstockObservationSchema.safeParse({
    sourceChain: 'SOLANA', sourceMint: candidate?.sourceMint, current: candidate?.value,
    pendingUpdate: candidate?.pendingUpdate ?? null, observedSlot: candidate?.observedSlot,
    observedAt: candidate?.observedAt, evaluatedAt: candidate?.evaluatedAt, validUntil: candidate?.validUntil,
  })
  if (!identity.success || !observation.success) throw new XstockReadError('invalid')
  // Rebuild from the validated fields so unknown properties never travel further.
  return Object.freeze({
    ...identity.data,
    sourceMint: observation.data.sourceMint,
    value: observation.data.current,
    pendingUpdate: observation.data.pendingUpdate ? Object.freeze({ ...observation.data.pendingUpdate }) : null,
    observedSlot: observation.data.observedSlot,
    observedAt: observation.data.observedAt,
    evaluatedAt: observation.data.evaluatedAt,
    validUntil: observation.data.validUntil,
  })
}

/** Compares positive decimal factors without converting them to binary floating point. */
export function equalDecimal(a: string, b: string): boolean {
  // Share arithmetic accepts '01.25' and '1.250' as 1.25, so drop both kinds of padding.
  const normalize = (value: string) => {
    const [whole = '', fraction = ''] = value.split('.')
    const significant = fraction.replace(/0+$/, '')
    return `${whole.replace(/^0+(?=\d)/, '')}${significant ? `.${significant}` : ''}`
  }
  return normalize(a) === normalize(b)
}
