import { describe, expect, it } from 'vitest'
import fixtures from './protocol-fixtures.json'
import { xstockRegistryResponseSchema, xstockBatchResponseSchema, xstockFreshResponseSchema, xstockObservationSchema } from '../../src/xstock/internal/protocol.js'
import { observation } from './fixtures.js'

describe('shield-core protocol v1 compatibility', () => {
  it('parses the pinned producer registry and every display/fresh outcome', () => {
    for (const [key, value] of Object.entries(fixtures)) {
      const schema = key === 'registry' ? xstockRegistryResponseSchema : key === 'display' ? xstockBatchResponseSchema : xstockFreshResponseSchema
      expect(schema.safeParse(value).success, key).toBe(true)
    }
  })
  it('pins the canonical cross-field time boundaries', () => {
    expect(xstockObservationSchema.safeParse({ ...observation, evaluatedAt: observation.observedAt - 90 }).success).toBe(true)
    expect(xstockObservationSchema.safeParse({ ...observation, evaluatedAt: observation.observedAt - 91 }).success).toBe(false)
    expect(xstockObservationSchema.safeParse({ ...observation, evaluatedAt: observation.observedAt + 5 }).success).toBe(true)
    expect(xstockObservationSchema.safeParse({ ...observation, evaluatedAt: observation.observedAt + 6 }).success).toBe(false)
    expect(xstockObservationSchema.safeParse({ ...observation, validUntil: observation.observedAt + 601 }).success).toBe(false)
  })
})
