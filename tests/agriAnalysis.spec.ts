import { describe, expect, test } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'fs'
import { join } from 'path'

import {
  pickBand,
  RawPoint,
  computeMonthlyReturns,
  computeQuoteChange,
  computeSeasonality,
  computeStorage,
  simulateStrategy,
  StrategyParams,
  computeLagChanges,
  summarizeBulletin,
  campaignDates,
  isValidMonthDay,
  storageCost,
  StorageTerms,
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

const SOY: StorageTerms = {
  start: '10-01',
  payFrom: '01-01',
  sellBy: '07-31',
  cost: 2,
  period: 'week'
}

describe('storage terms', () => {
  test('valid day-month, 29 february refused', () => {
    expect(isValidMonthDay('10-01')).toBe(true)
    expect(isValidMonthDay('02-29')).toBe(false)
    expect(isValidMonthDay('04-31')).toBe(false)
    expect(isValidMonthDay('1-01')).toBe(false)
  })

  test('campaign dates cross the year', () => {
    expect(campaignDates(SOY, 2024)).toEqual({
      start: '2024-10-01',
      payFrom: '2025-01-01',
      sellBy: '2025-07-31'
    })
    expect(() =>
      campaignDates({ ...SOY, payFrom: '09-30', sellBy: '10-15' }, 2024)
    ).toThrow()
  })

  test('weekly cost: every started week is paid', () => {
    const cost = (date: string) => storageCost(SOY, '2025-01-01', date)
    expect(cost('2024-12-30')).toEqual({ periods: 0, cost: 0 })
    expect(cost('2025-01-01')).toEqual({ periods: 1, cost: 2 })
    expect(cost('2025-01-07')).toEqual({ periods: 1, cost: 2 })
    expect(cost('2025-01-08')).toEqual({ periods: 2, cost: 4 })
  })

  test('monthly cost: every started month is paid in full', () => {
    const monthly = { ...SOY, period: 'month' as const, cost: 5 }
    const cost = (payFrom: string, date: string) =>
      storageCost(monthly, payFrom, date).periods
    expect(cost('2025-01-01', '2025-01-31')).toBe(1)
    expect(cost('2025-01-01', '2025-02-01')).toBe(2)
    expect(cost('2025-01-01', '2025-07-28')).toBe(7)
    expect(cost('2025-01-15', '2025-02-14')).toBe(1)
    expect(cost('2025-01-15', '2025-02-15')).toBe(2)
    expect(storageCost(monthly, '2025-01-01', '2025-07-28').cost).toBe(35)
  })
})

describe('computeStorage', () => {
  const points: RawPoint[] = [
    ['2023-09-25', 290, 290], // before the first campaign: data start earlier
    ['2023-10-02', 300, 300], // delivery 2023/24
    ['2023-11-06', null, null], // not quoted: no sale
    ['2024-01-08', 310, 310],
    ['2024-07-29', 330, 330], // last sale before 2024-07-31
    ['2024-09-02', 340, 340], // between campaigns: ignored
    ['2024-10-07', 400, 400], // delivery 2024/25
    ['2025-01-06', 420, 420],
    ['2025-07-28', 410, 410],
    ['2025-10-06', 380, 380] // 2025/26 ongoing
  ]
  const result = computeStorage(points, SOY)
  const [ongoing, c2024, c2023] = result.campaigns

  test('campaigns and status', () => {
    expect(result.campaigns.map(c => [c.label, c.status])).toEqual([
      ['2025/26', 'ongoing'],
      ['2024/25', 'complete'],
      ['2023/24', 'complete']
    ])
    expect(result.complete).toHaveLength(2)
    expect(ongoing.sales).toHaveLength(1)
  })

  test('net price and gain vs delivery', () => {
    expect(c2023.delivery).toMatchObject({
      date: '2023-10-02',
      price: 300,
      gain: 0
    })
    expect(c2023.sales.map(s => s.date)).toEqual([
      '2023-10-02',
      '2024-01-08',
      '2024-07-29'
    ])
    // 2024-01-08: 2 started weeks from 2024-01-01
    expect(c2023.sales[1]).toMatchObject({
      periods: 2,
      cost: 4,
      net: 306,
      gain: 6
    })
    // 2024-07-29: 210 days -> 31 started weeks
    expect(c2023.sales[2]).toMatchObject({
      periods: 31,
      cost: 62,
      net: 268,
      gain: -32
    })
    expect(c2023.best.date).toBe('2024-01-08')
    expect(c2023.deadline.date).toBe('2024-07-29')
    expect(c2023.deadlineGapDays).toBe(2)
    expect(c2024.sales[1]).toMatchObject({ periods: 1, cost: 2, gain: 18 })
  })

  test('weeks since delivery and stats on complete campaigns', () => {
    expect(c2023.delivery.week).toBe(1) // 2023-10-01 is a sunday
    expect(c2023.sales[1].week).toBe(15)
    expect(result.stats[1]).toMatchObject({ n: 2, median: 0, positive: 0 })
    expect(result.stats[15]).toMatchObject({ n: 1, median: 6, positive: 1 })
  })

  test('truncated when the data start after the delivery date', () => {
    const late = computeStorage(points.slice(1), SOY)
    expect(late.campaigns[2].status).toBe('truncated')
    expect(late.complete.map(c => c.label)).toEqual(['2024/25'])
  })
})

describe('computeStorage status', () => {
  test('a product dropped from the list is not ongoing for ever', () => {
    const points: RawPoint[] = [
      ['2023-09-25', 290, 290],
      ['2023-10-02', 300, 300],
      ['2024-01-08', 310, 310] // last quotation, before the sell-by date
    ]
    const status = (lastDate?: string) =>
      computeStorage(points, SOY, 'mid', lastDate).campaigns[0].status

    expect(status('2024-07-15')).toBe('ongoing')
    expect(status('2024-09-02')).toBe('complete')
  })

  test('delivery quoted too late: kept out of the statistics', () => {
    const result = computeStorage(
      [
        ['2023-09-25', 290, 290],
        ['2024-03-04', 300, 300],
        ['2024-07-29', 330, 330],
        ['2024-08-05', 330, 330]
      ],
      SOY
    )

    expect(result.campaigns[0].status).toBe('late')
    expect(result.campaigns[0].deliveryGapDays).toBe(155)
    expect(result.complete).toEqual([])
  })

  test('terms shorter than one year are valid in leap years too', () => {
    const terms = { ...SOY, sellBy: '09-30' }

    expect(campaignDates(terms, 2023).sellBy).toBe('2024-09-30')
    expect(() => campaignDates({ ...SOY, sellBy: '10-01' }, 2022)).toThrow()
    expect(() => campaignDates({ ...SOY, sellBy: '10-01' }, 2023)).toThrow()
  })
})

describe.skipIf(!existsSync(REAL))('real data VERONA:73 storage', () => {
  test('delivery price is the first CSV quotation on/after 1 october', () => {
    const rows = readdirSync(REAL)
      .filter(file => file.endsWith('.csv'))
      .flatMap(file =>
        readFileSync(join(REAL, file), 'utf8').trim().split('\n').slice(1)
      )
      .map(line => line.split(','))
      .filter(([, code]) => code === '73')
    const points: RawPoint[] = rows.map(([date, , low, high]) => [
      date,
      low === '' ? null : +low,
      high === '' ? null : +high
    ])
    const campaign = computeStorage(points, SOY).campaigns.find(
      c => c.year === 2024
    )
    const first = rows
      .filter(([date, , low, high]) => date >= '2024-10-01' && (low || high))
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))[0]

    expect(campaign.delivery.date).toBe(first[0])
    expect(campaign.delivery.price).toBe(
      observationValue(
        first[2] === '' ? null : +first[2],
        first[3] === '' ? null : +first[3],
        'mid'
      )
    )
    expect(campaign.status).toBe('complete')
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

describe('simulateStrategy', () => {
  // same data as computeStorage: SOY terms, 2 EUR/week from 1 january
  const points: RawPoint[] = [
    ['2023-09-25', 290, 290], // data start before the first delivery
    ['2023-10-02', 300, 300],
    ['2023-11-06', null, null],
    ['2024-01-08', 310, 310],
    ['2024-07-29', 330, 330],
    ['2024-10-07', 400, 400],
    ['2025-01-06', 420, 420],
    ['2025-07-28', 410, 410],
    ['2025-10-06', 380, 380]
  ]
  const analysis = computeStorage(points, SOY)
  const base: StrategyParams = {
    productionCost: 300,
    takeProfit: null,
    takeProfitUnit: 'eur',
    stopLoss: null,
    stopLossUnit: 'eur'
  }
  const run = (p: Partial<StrategyParams>) =>
    simulateStrategy(analysis, { ...base, ...p })
  const byLabel = (r: ReturnType<typeof run>) =>
    Object.fromEntries(r.results.map(x => [x.campaign.label, x]))

  test('no thresholds: deadline for complete, open for ongoing', () => {
    const r = byLabel(run({}))

    expect(r['2023/24']).toMatchObject({ reason: 'deadline', margin: -32 })
    expect(r['2023/24'].exit.date).toBe('2024-07-29')
    expect(r['2025/26'].reason).toBe('open')
  })

  test('take profit in EUR and % sells at the first quotation reaching it', () => {
    // net 300, 306, 268: +5 EUR -> 305 reached on 2024-01-08
    const eur = byLabel(run({ takeProfit: 5 }))['2023/24']
    expect(eur).toMatchObject({ reason: 'tp', margin: 6, vsDelivery: 6 })
    expect(eur.exit.date).toBe('2024-01-08')
    // +2% of 300 = 306: reached exactly
    expect(
      byLabel(run({ takeProfit: 2, takeProfitUnit: 'pct' }))['2023/24'].reason
    ).toBe('tp')
    // +3% = 309: never reached
    expect(
      byLabel(run({ takeProfit: 3, takeProfitUnit: 'pct' }))['2023/24'].reason
    ).toBe('deadline')
  })

  test('stop loss wins when both levels are met; delivery counts', () => {
    const r = byLabel(
      run({ productionCost: 400, stopLoss: 20, takeProfit: 100 })
    )

    // 2023/24: delivery net 300 <= 380 -> sold at delivery
    expect(r['2023/24']).toMatchObject({
      reason: 'sl',
      margin: -100,
      vsDelivery: 0
    })
    expect(r['2023/24'].exit.date).toBe('2023-10-02')
    // 2024/25: nets 400, 418, 350 -> stop loss on the last quotation
    expect(r['2024/25'].exit.date).toBe('2025-07-28')
    expect(r['2024/25'].vsBest).toBe(350 - 418)
    // equal levels: stop loss first
    expect(byLabel(run({ stopLoss: 0, takeProfit: 0 }))['2023/24'].reason).toBe(
      'sl'
    )
  })

  test('summary uses complete campaigns only', () => {
    const { summary } = run({
      productionCost: 400,
      stopLoss: 20,
      takeProfit: 100
    })

    expect(summary.n).toBe(2)
    expect(summary.reasons).toEqual({ tp: 0, sl: 2, deadline: 0 })
    expect(summary.marginWorst).toBe(-100)
    expect(summary.lossCount).toBe(2)
    expect(summary.beatDelivery).toBe(0)
  })
})
