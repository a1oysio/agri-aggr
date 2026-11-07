import { describe, expect, test } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'fs'
import { join } from 'path'

import {
  RawPoint,
  computeMonthlyReturns,
  computeQuoteChange,
  computeSeasonality,
  isoWeekOf,
  observationValue,
  quantile
} from '@/utils/agriAnalysis'

describe('observationValue', () => {
  test('midpoint, low, high and one-sided rows', () => {
    expect(observationValue(249, 250, 'mid')).toBe(249.5)
    expect(observationValue(249, 250, 'low')).toBe(249)
    expect(observationValue(249, 250, 'high')).toBe(250)
    expect(observationValue(null, 255, 'mid')).toBe(255)
    expect(observationValue(null, 255, 'low')).toBe(255)
    expect(observationValue(null, null, 'mid')).toBe(null)
  })
})

describe('computeMonthlyReturns', () => {
  const points: RawPoint[] = [
    ['2025-01-06', 240, 242],
    ['2025-01-13', 249, 250],
    ['2025-01-20', null, null], // not quoted: skipped, never 0
    ['2025-01-27', null, 255],
    ['2025-02-03', 260, 264], // single observation in february
    ['2024-12-30', 230, 232],
    ['2024-12-16', 235, 237]
  ]

  const result = computeMonthlyReturns(points)

  test('first to last quoted observation of the month', () => {
    const jan = result.cells[2025][1]

    expect(jan.first).toEqual({ date: '2025-01-06', value: 241 })
    expect(jan.last).toEqual({ date: '2025-01-27', value: 255 })
    expect(jan.n).toBe(3)
    expect(jan.pct).toBeCloseTo((255 / 241 - 1) * 100, 10)
  })

  test('month with a single observation has no change', () => {
    expect(result.cells[2025][2].n).toBe(1)
    expect(result.cells[2025][2].pct).toBe(null)
  })

  test('unsorted input, negative change, missing months absent', () => {
    expect(result.cells[2024][12].first.date).toBe('2024-12-16')
    expect(result.cells[2024][12].pct).toBeCloseTo((231 / 236 - 1) * 100, 10)
    expect(result.cells[2025][3]).toBeUndefined()
  })

  test('years most recent first, max abs', () => {
    expect(result.years).toEqual([2025, 2024])
    expect(result.maxAbsPct).toBeCloseTo((255 / 241 - 1) * 100, 10)
  })

  test('low / high fields', () => {
    const low = computeMonthlyReturns(points, 'low')
    expect(low.cells[2025][1].first.value).toBe(240)
    expect(low.cells[2025][1].last.value).toBe(255)
  })
})

const REAL = join(__dirname, '../../prezzi-agricoli/dataset/verona/prices')

describe.skipIf(!existsSync(REAL))('real data VERONA:4', () => {
  test('January 2025 matches the CSV rows', () => {
    const points: RawPoint[] = readFileSync(join(REAL, '2025.csv'), 'utf8')
      .trim()
      .split('\n')
      .slice(1)
      .map(line => line.split(','))
      .filter(([, code]) => code === '4')
      .map(([date, , low, high]) => [
        date,
        low === '' ? null : +low,
        high === '' ? null : +high
      ])

    const jan = computeMonthlyReturns(points).cells[2025][1]

    // 2025-01-13 249/250, 2025-01-20 252/253, 2025-01-27 255/256
    expect(jan.first).toEqual({ date: '2025-01-13', value: 249.5 })
    expect(jan.last).toEqual({ date: '2025-01-27', value: 255.5 })
    expect(jan.n).toBe(3)
    expect(jan.pct).toBeCloseTo((255.5 / 249.5 - 1) * 100, 10)
  })
})

describe('computeQuoteChange', () => {
  test('midpoint change vs previous quotation', () => {
    const change = computeQuoteChange(
      ['2025-02-03', 260, 264],
      ['2025-01-27', null, 255]
    )

    expect(change.last).toEqual({ date: '2025-02-03', value: 262 })
    expect(change.previous).toEqual({ date: '2025-01-27', value: 255 })
    expect(change.abs).toBe(7)
    expect(change.pct).toBeCloseTo((262 / 255 - 1) * 100, 10)
  })

  test('min / max fields', () => {
    const change = computeQuoteChange(
      ['2025-02-03', 260, 264],
      ['2025-01-27', 250, 255],
      'high'
    )
    expect(change.abs).toBe(9)
  })

  test('single quotation or nothing quoted', () => {
    const single = computeQuoteChange(['2024-10-04', 1.5, 1.7], null)
    expect(single.last.value).toBeCloseTo(1.6, 10)
    expect(single.abs).toBe(null)
    expect(single.pct).toBe(null)
    expect(computeQuoteChange(null, null)).toBe(null)
  })
})

describe('isoWeekOf', () => {
  test('Verona monday, Bologna thursday, year boundaries', () => {
    expect(isoWeekOf('2025-01-13')).toEqual({ year: 2025, week: 3 })
    expect(isoWeekOf('2025-01-02')).toEqual({ year: 2025, week: 1 })
    expect(isoWeekOf('2024-12-30')).toEqual({ year: 2025, week: 1 })
    expect(isoWeekOf('2020-12-28')).toEqual({ year: 2020, week: 53 })
    expect(isoWeekOf('2021-01-01')).toEqual({ year: 2020, week: 53 })
    expect(isoWeekOf('2026-11-09')).toEqual({ year: 2026, week: 46 })
  })
})

describe('quantile', () => {
  test('linear interpolation (type 7)', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5)
    expect(quantile([10, 20, 30, 40, 50], 0.1)).toBe(14)
    expect(quantile([7], 0.9)).toBe(7)
    expect(quantile([], 0.5)).toBe(null)
  })
})

describe('computeSeasonality', () => {
  // ISO weeks: 2023-01-09 w2, 2023-01-16 w3, 2024-01-08 w2, 2024-01-15 w3,
  // 2025-01-06 w2, 2025-01-13 w3
  const points: RawPoint[] = [
    ['2023-01-09', 100, 102],
    ['2023-01-16', 110, 112],
    ['2024-01-08', 120, 122],
    ['2024-01-15', null, null], // not quoted: no point, not in the stats
    ['2025-01-06', 90, 92],
    ['2025-01-13', 116, 116]
  ]

  test('calendar seasons, last season excluded from the stats', () => {
    const result = computeSeasonality(points)

    expect(result.seasons.map(s => s.label)).toEqual(['2025', '2024', '2023'])
    expect(result.last.label).toBe('2025')
    expect(result.history.map(s => s.label)).toEqual(['2024', '2023'])
    expect(result.seasons[1].points[3]).toBeUndefined()
    expect(result.stats[2]).toMatchObject({ n: 2, min: 101, max: 121 })
    expect(result.stats[2].median).toBe(111)
    expect(result.stats[3]).toMatchObject({ n: 1, min: 111, max: 111 })
    expect(result.stats[4]).toBeUndefined()
  })

  test('position of the latest observation vs the same week', () => {
    const { position } = computeSeasonality(points)

    expect(position.point).toMatchObject({ date: '2025-01-13', value: 116 })
    expect(position).toMatchObject({ n: 1, below: 1, equal: 0, rank: 100 })
    expect(position.vsMedianPct).toBeCloseTo((116 / 111 - 1) * 100, 10)
  })

  test('indexed: base 100 on the first quoted observation of the season', () => {
    const result = computeSeasonality(points, { indexed: true })

    expect(result.seasons[0].base.date).toBe('2025-01-06')
    expect(result.seasons[0].points[3].value).toBeCloseTo((116 / 91) * 100, 10)
    expect(result.seasons[0].points[3].price).toBe(116)
    expect(result.stats[2].values).toEqual([100, 100])
  })

  test('season starting in october (week 40) crosses the year', () => {
    const autumn: RawPoint[] = [
      ['2024-10-07', 400, 410], // w41 -> 2024/25
      ['2025-01-13', 420, 430], // w3  -> 2024/25
      ['2025-09-22', 380, 390], // w39 -> 2024/25
      ['2025-09-29', 390, 400] // w40 -> 2025/26
    ]
    const result = computeSeasonality(autumn, { startWeek: 40 })

    expect(result.order.slice(0, 2)).toEqual([40, 41])
    expect(result.order[result.order.length - 1]).toBe(39)
    expect(result.seasons.map(s => [s.label, s.n])).toEqual([
      ['2025/26', 1],
      ['2024/25', 3]
    ])
  })

  test('history limited to the last N seasons', () => {
    const result = computeSeasonality(points, { historySeasons: 1 })
    expect(result.history.map(s => s.label)).toEqual(['2024'])
    expect(result.stats[2].values).toEqual([121])
  })
})

describe.skipIf(!existsSync(REAL))('real data VERONA:4 seasonality', () => {
  test('every quoted CSV row is one point, 2025-01-13 in week 3', () => {
    const points: RawPoint[] = readdirSync(REAL)
      .filter(file => file.endsWith('.csv'))
      .flatMap(file =>
        readFileSync(join(REAL, file), 'utf8').trim().split('\n').slice(1)
      )
      .map(line => line.split(','))
      .filter(([, code]) => code === '4')
      .map(([date, , low, high]) => [
        date,
        low === '' ? null : +low,
        high === '' ? null : +high
      ])

    const quoted = points.filter(p => p[1] !== null || p[2] !== null)
    const result = computeSeasonality(points)

    expect(result.seasons.reduce((sum, s) => sum + s.n, 0)).toBe(quoted.length)
    expect(result.seasons.find(s => s.year === 2025).points[3]).toMatchObject({
      date: '2025-01-13',
      price: 249.5
    })
  })
})
