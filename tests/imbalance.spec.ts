import { describe, expect, test } from 'vitest'
import { computeImbalances } from '../src/utils/imbalance'

const bars = (...ranges: (number[] | null)[]) =>
  ranges.map((r, time) => (r ? { time, low: r[0], high: r[1] } : { time }))

const zones = (ranges: (number[] | null)[], minPct = 0) =>
  computeImbalances(bars(...ranges), minPct).map(z => [
    z.from,
    z.to,
    z.low,
    z.high,
    z.up
  ])

describe('computeImbalances', () => {
  test('gap up and gap down stay open', () => {
    expect(
      zones([
        [10, 11],
        [13, 14]
      ])
    ).toEqual([[0, null, 11, 13, true]])
    expect(
      zones([
        [13, 14],
        [10, 11]
      ])
    ).toEqual([[0, null, 11, 13, false]])
  })

  test('touching an edge is neither a gap nor a fill', () => {
    expect(
      zones([
        [10, 11],
        [11, 12]
      ])
    ).toEqual([])
    expect(
      zones([
        [10, 11],
        [13, 14],
        [11, 11]
      ])
    ).toContainEqual([0, null, 11, 13, true])
  })

  test('a bar covering the whole zone closes it', () => {
    expect(
      zones([
        [10, 11],
        [13, 14],
        [10, 14]
      ])
    ).toEqual([[0, 2, 11, 13, true]])
  })

  test('partial fill keeps the untouched part', () => {
    expect(
      zones([
        [10, 11],
        [13, 14],
        [12, 13]
      ])
    ).toEqual([
      [0, 2, 11, 13, true],
      [2, null, 11, 12, true]
    ])
  })

  test('a bar inside the zone splits it in two', () => {
    expect(
      zones([
        [10, 11],
        [15, 16],
        [12, 13]
      ])
    ).toEqual([
      [0, 2, 11, 15, true],
      [2, null, 11, 12, true],
      [2, null, 13, 15, true],
      // the bar itself left a gap below the previous one
      [1, null, 13, 15, false]
    ])
  })

  test('unquoted weeks are skipped, the gap is between quoted bars', () => {
    expect(zones([[10, 11], null, [13, 14]])).toEqual([[0, null, 11, 13, true]])
  })

  test('threshold applies to the original gap, not to what is left', () => {
    expect(
      zones(
        [
          [99, 100],
          [101, 102]
        ],
        2
      )
    ).toEqual([])
    expect(
      zones(
        [
          [99, 100],
          [103, 104],
          [101, 103]
        ],
        2
      )
    ).toEqual([
      [0, 2, 100, 103, true],
      [2, null, 100, 101, true]
    ])
  })

  test('rows with low > high cover [min, max]', () => {
    expect(
      zones([
        [11, 10],
        [14, 13]
      ])
    ).toEqual([[0, null, 11, 13, true]])
  })
})
