import { describe, expect, test } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'fs'
import { join } from 'path'

import {
  pickBand,
  RawPoint,
  computeMonthlyReturns,
  computeQuoteChange,
  computeSeasonality,
  computeLagChanges,
  summarizeBulletin,
  isoWeekOf,
  observationValue,
  quantile
} from '@/utils/agriAnalysis'
import { colorCap } from '@/utils/heatColors'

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

  const rowOf = (result, year: number) => result.rows.find(r => r.year === year)

  test('firstLast: first to last quoted observation of the month', () => {
    const result = computeMonthlyReturns(points, { method: 'firstLast' })
    const jan = rowOf(result, 2025).cells[1]

    expect(jan.base).toEqual({ date: '2025-01-06', value: 241 })
    expect(jan.last).toEqual({ date: '2025-01-27', value: 255 })
    expect(jan.n).toBe(3)
    expect(jan.pct).toBeCloseTo((255 / 241 - 1) * 100, 10)
    // single observation in february, unsorted input in december
    expect(rowOf(result, 2025).cells[2].pct).toBe(null)
    expect(rowOf(result, 2024).cells[12].pct).toBeCloseTo(
      (231 / 236 - 1) * 100,
      10
    )
    expect(rowOf(result, 2025).cells[3]).toBeUndefined()
    expect(result.rows.map(r => r.year)).toEqual([2025, 2024])
  })

  test('monthEnd: last observation vs the last of the previous month', () => {
    const result = computeMonthlyReturns(points)

    expect(rowOf(result, 2025).cells[1].base).toEqual({
      date: '2024-12-30',
      value: 231
    })
    expect(rowOf(result, 2025).cells[1].pct).toBeCloseTo(
      (255 / 231 - 1) * 100,
      10
    )
    expect(rowOf(result, 2025).cells[2].pct).toBeCloseTo(
      (262 / 255 - 1) * 100,
      10
    )
    expect(rowOf(result, 2024).cells[12].pct).toBe(null)
  })

  test('average: mean vs mean of the previous month', () => {
    const jan = rowOf(
      computeMonthlyReturns(points, { method: 'average' }),
      2025
    ).cells[1]

    expect(jan.mean).toBeCloseTo((241 + 249.5 + 255) / 3, 10)
    expect(jan.pct).toBeCloseTo((jan.mean / 233.5 - 1) * 100, 10)
  })

  test('previous month not quoted: no change, never an older month', () => {
    const gap: RawPoint[] = [
      ['2025-01-27', 100, 100],
      ['2025-02-10', null, null],
      ['2025-03-31', 120, 120]
    ]

    for (const method of ['monthEnd', 'average'] as const) {
      const [row] = computeMonthlyReturns(gap, { method }).rows
      expect(row.cells[2]).toBeUndefined()
      expect(row.cells[3].pct).toBe(null)
      expect(row.total).toBeCloseTo(20, 10)
    }
  })

  test('rows by season: october to september', () => {
    const result = computeMonthlyReturns(
      [
        ['2024-09-30', 90, 90],
        ['2024-10-07', 100, 100],
        ['2025-09-29', 130, 130],
        ['2025-10-06', 110, 110]
      ],
      { startMonth: 9 }
    )

    expect(result.order).toEqual([10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(result.rows.map(r => r.label)).toEqual([
      '2025/26',
      '2024/25',
      '2023/24'
    ])
    expect(result.rows[1].total).toBeCloseTo(30, 10)
    // the first month of a season is compared with the season before
    expect(result.rows[1].cells[10].base.date).toBe('2024-09-30')
  })

  test('low / high fields', () => {
    const jan = rowOf(
      computeMonthlyReturns(points, { field: 'low', method: 'firstLast' }),
      2025
    ).cells[1]
    expect(jan.first.value).toBe(240)
    expect(jan.last.value).toBe(255)
  })

  describe('summary', () => {
    // january / february of 4 years: february +10%, -10%, +20%, then +50%
    const years: RawPoint[] = [
      ['2022-01-31', 100, 100],
      ['2022-02-28', 110, 110],
      ['2023-01-30', 100, 100],
      ['2023-02-27', 90, 90],
      ['2024-01-29', 100, 100],
      ['2024-02-26', 120, 120],
      ['2025-01-27', 100, 100],
      ['2025-02-10', 150, 150]
    ]

    test('month and row still open are shown but not counted', () => {
      const result = computeMonthlyReturns(years, {
        lastBulletin: '2025-02-10'
      })

      expect(result.rows[0].open).toBe(true)
      expect(result.rows[0].cells[2]).toMatchObject({ open: true })
      expect(result.rows[0].cells[2].pct).toBeCloseTo(50, 10)
      expect(result.stats[2]).toMatchObject({ n: 3, up: 2 })
      expect(result.stats[2].mean).toBeCloseTo(20 / 3, 10)
      expect(result.stats[2].median).toBeCloseTo(10, 10)
      expect(result.totalStats.n).toBe(3)
      expect(result.stats[1]).toBe(null)
    })

    test('month closed when the next bulletin falls in the next one', () => {
      const result = computeMonthlyReturns(years, {
        lastBulletin: '2025-02-24'
      })

      expect(result.rows[0].cells[2].open).toBe(false)
      expect(result.rows[0].open).toBe(true)
      expect(result.stats[2].n).toBe(4)
    })
  })
})

describe('colorCap', () => {
  test('percentile, max, manual', () => {
    const values = [...Array.from({ length: 20 }, () => -2), null, 80]

    expect(colorCap(values, 'max', 5)).toBe(80)
    expect(colorCap(values, 'p95', 5)).toBe(2)
    expect(colorCap(values, 'manual', 5)).toBe(5)
    expect(colorCap([], 'p95', 5)).toBe(0)
    // almost everything unchanged: fall back to the max
    expect(colorCap([...Array(40).fill(0), 3], 'p95', 5)).toBe(3)
  })
})

const REAL = join(__dirname, '../../datini/dataset/verona/prices')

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

    const [row] = computeMonthlyReturns(points, { method: 'firstLast' }).rows
    const jan = row.cells[1]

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

  test('two observations in the same ISO week: the last quoted one counts', () => {
    const result = computeSeasonality(
      [
        ['2014-05-28', 100, 100],
        ['2014-05-30', 110, 110], // same week
        ['2014-05-31', null, null], // not quoted: does not replace
        ['2014-06-06', 120, 120]
      ],
      { indexed: true }
    )
    const season = result.seasons[0]

    expect(season.n).toBe(2)
    expect(season.base.date).toBe('2014-05-28')
    expect(season.points[22]).toMatchObject({ date: '2014-05-30', price: 110 })
    expect(season.points[22].value).toBeCloseTo(110, 10)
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

describe('computeLagChanges', () => {
  const points: RawPoint[] = [
    ['2024-02-05', 200, 200], // 52 weeks before 2025-02-03
    ['2024-11-04', 230, 230], // 13 weeks before
    ['2025-01-06', 240, 242], // 4 weeks before
    ['2025-01-27', null, null], // 1 week before: not quoted
    ['2025-02-03', 260, 264]
  ]

  test('exact ISO week, never a nearby one', () => {
    const result = computeLagChanges(points)

    expect(result.last).toEqual({ date: '2025-02-03', value: 262 })
    expect(result.changes.map(c => c.weeks)).toEqual([1, 4, 13, 52])
    expect(result.changes[0]).toMatchObject({
      weekOf: '2025-01-27',
      reference: null,
      pct: null
    })
    expect(result.changes[1].reference).toEqual({
      date: '2025-01-06',
      value: 241
    })
    expect(result.changes[1].abs).toBe(21)
    expect(result.changes[2].pct).toBeCloseTo((262 / 230 - 1) * 100, 10)
    expect(result.changes[3].reference.date).toBe('2024-02-05')
  })

  test('Bologna thursday dates fall in the same ISO weeks', () => {
    const result = computeLagChanges([
      ['2025-01-02', 100, 110],
      ['2025-01-09', 110, 120]
    ])
    expect(result.changes[0].reference.date).toBe('2025-01-02')
    expect(result.changes[0].weekOf).toBe('2024-12-30')
  })

  test('never quoted', () => {
    expect(computeLagChanges([['2025-01-06', null, null]])).toBe(null)
  })
})

describe('summarizeBulletin', () => {
  const products = [
    {
      market: 'VERONA:4',
      current: ['2025-02-03', 260, 264],
      previous: ['2025-01-27', null, 255],
      last_before: null
    },
    {
      market: 'VERONA:2',
      current: ['2025-02-03', 270, 272],
      previous: ['2025-01-27', 271, 271],
      last_before: null
    },
    {
      market: 'VERONA:3',
      current: ['2025-02-03', 200, 210],
      previous: ['2025-01-27', 210, 220],
      last_before: null
    },
    {
      market: 'VERONA:9',
      current: ['2025-02-03', 1.5, 1.7],
      previous: null,
      last_before: ['2024-10-04', 1.4, 1.6]
    },
    {
      market: 'VERONA:8',
      current: ['2025-02-03', 5, 5],
      previous: null,
      last_before: null
    },
    {
      market: 'VERONA:7',
      current: null,
      previous: ['2025-01-27', 3, 4],
      last_before: null
    }
  ] as any

  const summary = summarizeBulletin(products)

  test('changed sorted by %, unchanged on the same midpoint', () => {
    expect(summary.changed.map(c => c.market)).toEqual(['VERONA:4', 'VERONA:3'])
    expect(summary.changed[0]).toMatchObject({ abs: 7 })
    expect(summary.changed[1].pct).toBeCloseTo((205 / 215 - 1) * 100, 10)
    // 270/272 and 271/271: same midpoint, different min/max
    expect(summary.unchanged.map(c => c.market)).toEqual(['VERONA:2'])
  })

  test('back on the list and out of the list', () => {
    expect(summary.back).toEqual([
      {
        market: 'VERONA:9',
        current: { date: '2025-02-03', value: 1.6 },
        lastBefore: { date: '2024-10-04', value: 1.5 },
        weeksAway: 18
      },
      {
        market: 'VERONA:8',
        current: { date: '2025-02-03', value: 5 },
        lastBefore: null,
        weeksAway: null
      }
    ])
    expect(summary.out).toEqual([
      { market: 'VERONA:7', previous: { date: '2025-01-27', value: 3.5 } }
    ])
  })

  test('identical bulletin: same low and high for every product', () => {
    expect(summary.identical).toBe(false)
    const same = [1, 2, 3].map(code => ({
      market: 'VERONA:' + code,
      current: ['2026-11-09', 100 + code, 110 + code],
      previous: ['2026-11-02', 100 + code, 110 + code],
      last_before: null
    })) as any
    expect(summarizeBulletin(same, 'mid', 3).identical).toBe(true)
    expect(summarizeBulletin(same, 'mid', 4).identical).toBe(false)
  })
})

describe('pickBand', () => {
  const band = (id: string, minPct: number) => ({
    id,
    minPct,
    upColor: 'green',
    downColor: 'red',
    effect: 'none' as const
  })
  // not sorted on purpose
  const bands = [band('c', 5), band('a', 1), band('b', 3)]

  test('highest band reached by |pct|, sign ignored', () => {
    expect(pickBand(1, bands).id).toBe('a')
    expect(pickBand(4.99, bands).id).toBe('b')
    expect(pickBand(-5, bands).id).toBe('c')
    expect(pickBand(-12, bands).id).toBe('c')
  })

  test('below the lowest band, zero, null => no band', () => {
    expect(pickBand(0.99, bands)).toBe(null)
    expect(pickBand(0, bands)).toBe(null)
    expect(pickBand(null, bands)).toBe(null)
    expect(pickBand(3, [])).toBe(null)
  })

  test('compares the % rounded as displayed (2 decimals)', () => {
    expect(pickBand(2.996, bands).id).toBe('b') // shown as +3,00%
    expect(pickBand(2.994, bands).id).toBe('a') // shown as +2,99%
  })
})
