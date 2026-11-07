import { describe, expect, test } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'

import {
  RawPoint,
  computeMonthlyReturns,
  computeQuoteChange,
  observationValue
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
