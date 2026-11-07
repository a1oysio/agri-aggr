import { describe, expect, test, vi } from 'vitest'

// helpers.ts imports the store, which is not needed for pure date helpers
vi.mock('@/store', () => ({ default: { state: {} } }))

import {
  MONTH,
  WEEK,
  YEAR,
  floorTimestampToIsoWeek,
  floorTimestampToTimeframe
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
