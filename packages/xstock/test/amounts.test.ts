import { describe, expect, it } from 'vitest'
import { formatXstockShares, parseXstockShares } from '../src/amounts.js'
import { binding, observation, NOW } from './fixtures.js'

const context = { binding, observation } as Parameters<typeof formatXstockShares>[1]
describe('exact share amounts', () => {
  it('converts shares once and rounds atomic dust down', () => {
    expect(formatXstockShares(100000000n, context, NOW)).toBe('1.25')
    expect(parseXstockShares('1', context, NOW)).toBe(80000000n)
    expect(parseXstockShares('0.00000002', context, NOW)).toBe(1n)
    expect(formatXstockShares(0n, context, NOW)).toBe('0')
    expect(formatXstockShares(-100000000n, context, NOW)).toBe('-1.25')
  })
  it('preserves the reference NVDAx multiplier and values beyond Number precision', () => {
    const exact = { ...context, observation: { ...observation, current: '1.001701196801074' } }
    expect(formatXstockShares(100000000n, exact, NOW)).toBe('1.001701196801074')
    expect(parseXstockShares('1.001701196801074', exact, NOW)).toBe(100000000n)
    expect(formatXstockShares(123456789012345678901234567n, exact, NOW)).toBe('1236668133068843491.22074434020569711524958')
  })
  it.each(['0', '-1', '1e3', 'NaN', 'Infinity', '.', '0.000000001'])('rejects invalid or atomic dust input %s', (value) => {
    expect(() => parseXstockShares(value, context, NOW)).toThrow()
  })
  it('rejects u128 overflow, missing factors, mismatched sources, and decimals conflicts', () => {
    expect(() => parseXstockShares((2n ** 128n).toString(), context, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { ...context, observation: null } as any, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { ...context, binding: { ...binding, decimals: 6 } } as any, NOW)).toThrow()
    expect(() => formatXstockShares(1n, { ...context, observation: { ...observation, sourceMint: 'A'.repeat(32) } }, NOW)).toThrow()
  })
  it('stops at expiry and pending activation without promoting the scheduled factor', () => {
    const scheduled = { ...context, observation: { ...observation, pendingUpdate: { value: '2', effectiveAt: NOW / 1000 + 10 } } }
    expect(formatXstockShares(100000000n, scheduled, NOW)).toBe('1.25')
    expect(() => formatXstockShares(1n, scheduled, NOW + 10000)).toThrow()
    expect(() => formatXstockShares(1n, context, NOW + 600000)).toThrow()
    expect(() => formatXstockShares(1n, context, NOW - 6000)).toThrow()
  })
})
