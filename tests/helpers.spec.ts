import { describe, expect, test, vi } from 'vitest'

// helpers.ts imports the store, which is not needed for pure date helpers
vi.mock('@/store', () => ({ default: { state: {} } }))

import {
  AGRI_TIMEFRAMES,
  MONTH,
  QUARTER,
  SEMESTER,
  WEEK,
  WEEK2,
  WEEK3,
  YEAR,
  countMissingBars,
  floorTimestampToIsoWeek,
  floorTimestampToTimeframe,
  getTimeframeForHuman,
  nextTimeframeTimestamp
} from '@/utils/helpers'

const sec = (date: string) => Date.parse(date + 'T00:00:00Z') / 1000

describe('floorTimestampToTimeframe (weekly = ISO monday)', () => {
  test('Verona monday observation stays on its monday', () => {
    // VERONA:4 Grano Fino, 2025-01-13 (monday)
    expect(floorTimestampToTimeframe(sec('2025-01-13'), WEEK)).toBe(
      sec('2025-01-13')
    )
  })

  test('Bologna thursday observation goes to the monday of its ISO week', () => {
    // BOLOGNA:649, 2025-01-02 (thursday)
    expect(floorTimestampToTimeframe(sec('2025-01-02'), WEEK)).toBe(
      sec('2024-12-30')
    )
  })

  test('Verona friday (avicunicoli) and sunday 23:59 stay in the same week', () => {
    expect(floorTimestampToTimeframe(sec('2024-10-04'), WEEK)).toBe(
      sec('2024-09-30')
    )
    expect(floorTimestampToIsoWeek(sec('2025-01-19') + 86399)).toBe(
      sec('2025-01-13')
    )
  })

  test('not the epoch-aligned thursday of the plain floor', () => {
    const plainFloor = Math.floor(sec('2025-01-13') / WEEK) * WEEK
    expect(new Date(plainFloor * 1000).getUTCDay()).toBe(4)
    expect(
      new Date(
        floorTimestampToTimeframe(sec('2025-01-13'), WEEK) * 1000
      ).getUTCDay()
    ).toBe(1)
  })

  test('month and year align on calendar boundaries (UTC)', () => {
    expect(floorTimestampToTimeframe(sec('2025-02-27'), MONTH)).toBe(
      sec('2025-02-01')
    )
    expect(floorTimestampToTimeframe(sec('2025-02-27'), YEAR)).toBe(
      sec('2025-01-01')
    )
  })

  test('other timeframes keep the original behaviour', () => {
    expect(floorTimestampToTimeframe(3601, 3600)).toBe(3600)
    expect(floorTimestampToTimeframe(sec('2025-01-13') + 5000, 86400)).toBe(
      sec('2025-01-13')
    )
  })
})

describe('agri timeframes (same ids and alignment as aggr-server)', () => {
  test('14 and 21 days start on a monday, anchored on 1970-01-05', () => {
    for (const tf of [WEEK2, WEEK3]) {
      for (const date of ['2025-01-02', '2025-01-13', '2026-11-09']) {
        const t = floorTimestampToTimeframe(sec(date), tf)
        expect(new Date(t * 1000).getUTCDay()).toBe(1)
        expect((t - sec('1970-01-05')) % tf).toBe(0)
        expect(t).toBeLessThanOrEqual(sec(date))
        expect(sec(date) - t).toBeLessThan(tf)
      }
    }
    // same groups as the server test fixture
    expect(floorTimestampToTimeframe(sec('2025-01-13'), WEEK2)).toBe(
      sec('2025-01-06')
    )
  })

  test('quarter and half-year align on calendar boundaries', () => {
    expect(floorTimestampToTimeframe(sec('2025-08-18'), QUARTER)).toBe(
      sec('2025-07-01')
    )
    expect(floorTimestampToTimeframe(sec('2025-08-18'), SEMESTER)).toBe(
      sec('2025-07-01')
    )
    expect(floorTimestampToTimeframe(sec('2025-05-18'), SEMESTER)).toBe(
      sec('2025-01-01')
    )
  })

  test('nextTimeframeTimestamp follows the calendar', () => {
    expect(nextTimeframeTimestamp(sec('2025-01-01'), MONTH)).toBe(
      sec('2025-02-01')
    )
    expect(nextTimeframeTimestamp(sec('2025-02-01'), MONTH)).toBe(
      sec('2025-03-01')
    )
    expect(nextTimeframeTimestamp(sec('2025-10-01'), QUARTER)).toBe(
      sec('2026-01-01')
    )
    expect(nextTimeframeTimestamp(sec('2025-07-01'), SEMESTER)).toBe(
      sec('2026-01-01')
    )
    expect(nextTimeframeTimestamp(sec('2024-01-01'), YEAR)).toBe(
      sec('2025-01-01')
    )
    expect(nextTimeframeTimestamp(sec('2025-01-06'), WEEK2)).toBe(
      sec('2025-01-20')
    )
  })

  test('countMissingBars counts empty periods between two bars', () => {
    expect(countMissingBars(sec('2025-01-01'), sec('2025-02-01'), MONTH)).toBe(
      0
    )
    expect(countMissingBars(sec('2025-01-01'), sec('2025-04-01'), MONTH)).toBe(
      2
    )
    expect(countMissingBars(sec('2025-01-13'), sec('2025-02-03'), WEEK)).toBe(2)
    expect(countMissingBars(sec('2020-01-01'), sec('2025-01-01'), YEAR)).toBe(4)
  })

  test('labels', () => {
    expect(AGRI_TIMEFRAMES.map(tf => getTimeframeForHuman(tf.value))).toEqual([
      '7G',
      '14G',
      '21G',
      '1M',
      '3M',
      '6M',
      '1A'
    ])
  })
})
