import { describe, expect, it } from 'vitest'
import { assertXstockMultiplierUsable, formatXstockShares, parseXstockShares } from '../../src/xstock/utils/shares.js'
import { toMultiplier } from '../../src/xstock/internal/multiplier.js'
import type { XstockBinding } from '../../src/xstock/internal/protocol.js'
import { binding, observation, NOW } from './fixtures.js'

const reading = toMultiplier(binding as XstockBinding, observation, 0)
const factor = { value: '1.25', decimals: 8 }

describe('exact share amounts', () => {
  it.each([['an authority reading', reading], ['a caller-sourced factor', factor]])('converts shares once and rounds atomic dust down with %s', (_, multiplier) => {
    expect(formatXstockShares(100000000n, multiplier, NOW)).toBe('1.25')
    expect(parseXstockShares('1', multiplier, NOW)).toBe(80000000n)
    expect(parseXstockShares('0.00000002', multiplier, NOW)).toBe(1n)
    expect(formatXstockShares(0n, multiplier, NOW)).toBe('0')
    expect(formatXstockShares(-100000000n, multiplier, NOW)).toBe('-1.25')
  })
  it('preserves the reference NVDAx multiplier and values beyond Number precision', () => {
    const exact = { ...reading, value: '1.001701196801074' }
    expect(formatXstockShares(100000000n, exact, NOW)).toBe('1.001701196801074')
    expect(parseXstockShares('1.001701196801074', exact, NOW)).toBe(100000000n)
    expect(formatXstockShares(123456789012345678901234567n, exact, NOW)).toBe('1236668133068843491.22074434020569711524958')
  })
  it.each(['0', '-1', '1e3', 'NaN', 'Infinity', '.', '0.000000001'])('rejects invalid or atomic dust input %s', (value) => {
    expect(() => parseXstockShares(value, reading, NOW)).toThrow()
    expect(() => parseXstockShares(value, factor)).toThrow()
  })
  it('rejects u128 overflow, missing multipliers, and malformed readings or factors', () => {
    expect(() => parseXstockShares((2n ** 128n).toString(), reading, NOW)).toThrow()
    // A missing multiplier must never be treated as factor one.
    expect(() => formatXstockShares(1n, undefined as any)).toThrow(/never factor one/)
    expect(() => formatXstockShares(1n, null as any)).toThrow(/never factor one/)
    expect(() => formatXstockShares(1n, { ...reading, decimals: 6 }, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { ...reading, sourceMint: 'not a mint' }, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { ...reading, value: '0' }, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { value: '0', decimals: 8 })).toThrow(/positive/)
    expect(() => formatXstockShares(1n, { value: '1.25', decimals: 1.5 })).toThrow(/decimals/)
    expect(() => formatXstockShares(1n, { value: '1e2', decimals: 8 })).toThrow()
  })
  it('stops a reading at expiry and pending activation without promoting the scheduled factor', () => {
    const scheduled = { ...reading, pendingUpdate: { value: '2', effectiveAt: NOW / 1000 + 10 } }
    expect(formatXstockShares(100000000n, scheduled, NOW)).toBe('1.25')
    expect(() => formatXstockShares(1n, scheduled, NOW + 10000)).toThrow(/expired/)
    expect(() => formatXstockShares(1n, reading, NOW + 600000)).toThrow(/expired/)
    expect(() => formatXstockShares(1n, reading, NOW - 6000)).toThrow(/invalid/)
  })
  it('leaves a caller-sourced factor to the caller: no deadline applies', () => {
    expect(formatXstockShares(100000000n, factor, NOW + 10 ** 9)).toBe('1.25')
  })
  it('accepts a reading that crossed a JSON boundary and drops unknown properties', () => {
    const revived = JSON.parse(JSON.stringify({ ...reading, injected: true }))
    const usable = assertXstockMultiplierUsable(revived, NOW)
    expect(usable).toEqual(reading)
    expect(parseXstockShares('1', revived, NOW)).toBe(80000000n)
  })
})
