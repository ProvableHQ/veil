import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { xstockSharesToToken } from '../../src/xstock/actions/xstockSharesToToken.js'
import { assertXstockMultiplierIsCurrent } from '../../src/xstock/actions/assertXstockMultiplierIsCurrent.js'
import { recheckXstockSharesOnBroadcast } from '../../src/xstock/actions/recheckXstockSharesOnBroadcast.js'
import { verifyXstockShares } from '../../src/xstock/utils/shares.js'
import { XstockMultiplierChangedError } from '../../src/xstock/errors.js'
import { setup, transportClient, token, NOW } from './fixtures.js'

const factor = { value: '1.25', decimals: 8 }
const prepared = { type: 'transaction-prepared', transactionId: 'at1tx', transaction: {} } as any

/** Builds the authority fixture with helpers to move the issuer factor and count signing reads. */
function authority() {
  const source = setup()
  const bump = (current: string) => { source.outcome.observation = { ...source.outcome.observation, observedSlot: source.outcome.observation.observedSlot + 1, current } }
  const reads = () => source.fetch.mock.calls.filter(([input]) => String(input).includes('/observation?')).length
  return { ...source, bump, reads }
}

beforeEach(() => {
  // Observations are timestamped at NOW; share math checks a reading against the clock.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
})
afterEach(() => { vi.useRealTimers() })

describe('xstockSharesToToken', () => {
  it('sizes a raw amount once from a signing-grade reading and returns plain data', async () => {
    const { client, reads } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    expect(sized).toMatchObject({ amount: 80000000n, shares: '1', multiplier: { value: '1.25', decimals: 8 } })
    expect(reads()).toBe(1)
    const { amount: _amount, ...data } = sized
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  })
  it('sizes a fresh reading on the configured clock rather than the system clock', async () => {
    // The fixture's clock stays at NOW while the system clock is the real present.
    vi.useRealTimers()
    const { client } = authority()
    expect((await client.xstockSharesToToken({ token, shares: '1' })).amount).toBe(80000000n)
  })
  it('uses a supplied multiplier without a client authority or a request', async () => {
    const { fetch } = authority()
    const sized = await xstockSharesToToken(transportClient(), { token, shares: '1', multiplier: { value: '2', decimals: 8 } })
    expect(sized.amount).toBe(50000000n)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('requires authority wiring when no multiplier is supplied and rejects dust', async () => {
    await expect(xstockSharesToToken(transportClient(), { token, shares: '1' })).rejects.toThrow(/xstockActions/)
    const { client } = authority()
    await expect(client.xstockSharesToToken({ token, shares: '0.000000001' })).rejects.toThrow(/atomic/)
  })
})

describe('verifyXstockShares', () => {
  it('checks arithmetic only, including for an expired reading', async () => {
    const { client } = authority()
    const { multiplier } = await client.xstockSharesToToken({ token, shares: '1' })
    expect(verifyXstockShares({ shares: '1', multiplier: factor, amount: 80000000n })).toBe(true)
    expect(verifyXstockShares({ shares: '1', multiplier: factor, amount: 80000001n })).toBe(false)
    vi.setSystemTime(NOW + 3_600_000)
    expect(verifyXstockShares({ shares: '1', multiplier, amount: 80000000n })).toBe(true)
    expect(() => verifyXstockShares({ shares: '1', multiplier: undefined as never, amount: 1n })).toThrow(/never factor one/)
  })
})

describe('assertXstockMultiplierIsCurrent', () => {
  it('returns the latest reading while the factor and debit hold', async () => {
    const { client } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const latest = await client.assertXstockMultiplierIsCurrent(sized)
    expect(latest.value).toBe('1.25')
    // A caller-sourced factor is confirmed by token.
    expect((await client.assertXstockMultiplierIsCurrent({ shares: '1', multiplier: factor, amount: 80000000n, token })).value).toBe('1.25')
    await expect(client.assertXstockMultiplierIsCurrent({ shares: '1', multiplier: factor, amount: 80000000n })).rejects.toThrow(/requires token/)
    // Share arithmetic accepts padded factors, so an unchanged one must not read as changed.
    expect((await client.assertXstockMultiplierIsCurrent({ shares: '1', multiplier: { value: '01.250', decimals: 8 }, amount: 80000000n, token })).value).toBe('1.25')
  })
  it('throws a typed error carrying the latest reading when the factor changed', async () => {
    const { client, bump } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    bump('1.3')
    const error = await client.assertXstockMultiplierIsCurrent(sized).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(XstockMultiplierChangedError)
    expect(error).toMatchObject({ previous: '1.25', latest: { value: '1.3' } })
  })
  it('requires review on a changed factor even when the rounded debit is equal', async () => {
    const { client, bump } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '0.00000002' })
    expect(sized.amount).toBe(1n)
    bump('1.3')
    await expect(client.assertXstockMultiplierIsCurrent(sized)).rejects.toBeInstanceOf(XstockMultiplierChangedError)
  })
  it('rejects an amount that does not match its own shares before contacting the authority', async () => {
    const { client, reads } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    await expect(client.assertXstockMultiplierIsCurrent({ ...sized, amount: 90000000n })).rejects.toThrow(/does not match/)
    expect(reads()).toBe(1)
  })
  it('surfaces a pending issuer update as a read failure rather than a change', async () => {
    const { client, outcome } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    outcome.observation = { ...outcome.observation, observedSlot: 101, pendingUpdate: { value: '2', effectiveAt: NOW / 1000 + 30 } }
    await expect(client.assertXstockMultiplierIsCurrent(sized)).rejects.toMatchObject({ reason: 'activation-pending' })
  })
})

describe('recheckXstockSharesOnBroadcast', () => {
  it('confirms immediately, again at the prepared checkpoint, and forwards every event', async () => {
    const { client, reads } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const seen: string[] = []
    const onProgress = await client.recheckXstockSharesOnBroadcast({ ...sized, onProgress: (event) => { seen.push(event.type) } })
    expect(reads()).toBe(2)
    await onProgress({ type: 'proving-started' } as any)
    expect(reads()).toBe(2)
    await onProgress(prepared)
    // Once ahead of the caller's handler and once after it returns.
    expect(reads()).toBe(4)
    expect(seen).toEqual(['proving-started', 'transaction-prepared'])
  })
  it('confirms once at the prepared checkpoint when no caller handler can delay the send', async () => {
    const { client, reads } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const onProgress = await client.recheckXstockSharesOnBroadcast(sized)
    await onProgress(prepared)
    expect(reads()).toBe(3)
  })
  it('vetoes the send when the factor changes while the caller handler waits', async () => {
    const { client, bump } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const onProgress = await client.recheckXstockSharesOnBroadcast({ ...sized, onProgress: () => { bump('2') } })
    await expect(onProgress(prepared)).rejects.toBeInstanceOf(XstockMultiplierChangedError)
  })
  it('throws before returning a handler when the factor already changed', async () => {
    const { client, bump } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    bump('1.3')
    await expect(client.recheckXstockSharesOnBroadcast(sized)).rejects.toBeInstanceOf(XstockMultiplierChangedError)
  })
  it('vetoes the prepared transaction before the caller handler sees it', async () => {
    const { client, bump } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const seen: string[] = []
    const onProgress = await client.recheckXstockSharesOnBroadcast({ ...sized, onProgress: (event) => { seen.push(event.type) } })
    bump('2')
    await expect(onProgress(prepared)).rejects.toBeInstanceOf(XstockMultiplierChangedError)
    expect(seen).toEqual([])
  })
  it('runs the host identity check on every fresh reading and lets it veto', async () => {
    const { client } = authority()
    const sized = await client.xstockSharesToToken({ token, shares: '1' })
    const check = vi.fn()
    const onProgress = await client.recheckXstockSharesOnBroadcast({ ...sized, check })
    await onProgress(prepared)
    expect(check).toHaveBeenCalledTimes(2)
    expect(check.mock.calls[0]![0]).toMatchObject({ value: '1.25' })
    await expect(client.recheckXstockSharesOnBroadcast({ ...sized, check: () => { throw new Error('wrong token') } })).rejects.toThrow('wrong token')
  })
})
