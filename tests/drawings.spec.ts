import { describe, expect, test } from 'vitest'
import { hitTest, logicalToTime, timeToLogical } from '../src/utils/drawings'
import drawings from '../src/store/drawings'

const day = (date: string) => Date.parse(date + 'T00:00:00Z') / 1000
// mondays (Verona); Bologna dates are thursdays and fall between two bars
const times = ['2025-01-06', '2025-01-13', '2025-01-20'].map(day)

describe('time <-> bar index', () => {
  test('on a bar, between bars, outside the data', () => {
    expect(timeToLogical(times, day('2025-01-13'))).toBe(1)
    expect(timeToLogical(times, day('2025-01-16'))).toBeCloseTo(1 + 3 / 7)
    expect(timeToLogical(times, day('2024-12-30'))).toBe(-1)
    expect(timeToLogical(times, day('2025-02-03'))).toBe(4)
  })

  test('round trip', () => {
    for (const date of [
      '2024-12-23',
      '2025-01-09',
      '2025-01-20',
      '2025-03-03'
    ]) {
      expect(logicalToTime(times, timeToLogical(times, day(date)))).toBe(
        day(date)
      )
    }
  })
})

describe('hitTest', () => {
  const rect = { type: 'rect' as const, x1: 100, y1: 100, x2: 200, y2: 200 }

  test('horizontal line', () => {
    expect(hitTest({ type: 'hline', y1: 50 }, 10, 53)).toBe('move')
    expect(hitTest({ type: 'hline', y1: 50 }, 10, 60)).toBeNull()
  })

  test('rectangle corners, border and inside', () => {
    expect(hitTest(rect, 102, 198)).toBe('c12')
    expect(hitTest(rect, 150, 101)).toBe('move')
    expect(hitTest(rect, 150, 150)).toBeNull()
    expect(hitTest(rect, 150, 150, true)).toBe('move')
    expect(hitTest(rect, 300, 100, true)).toBeNull()
  })
})

describe('drawings store', () => {
  test('add, restyle and remove, by product', () => {
    const state = JSON.parse(JSON.stringify(drawings.state))
    const m = drawings.mutations
    const drawing = {
      id: 'a',
      type: 'hline',
      price: 249,
      ...state.styles.hline
    }

    m.ADD_DRAWING(state, { market: 'VERONA:4', drawing })
    m.UPDATE_DRAWING(state, {
      market: 'VERONA:4',
      id: 'a',
      changes: { width: 3 }
    })

    expect(state.byMarket['VERONA:4'][0]).toMatchObject({
      price: 249,
      width: 3
    })
    expect(state.byMarket['VERONA:73']).toBeUndefined()
    expect(state.styles.hline.width).toBe(3)

    m.REMOVE_DRAWING(state, { market: 'VERONA:4', id: 'a' })
    expect(state.byMarket['VERONA:4']).toEqual([])
  })
})
