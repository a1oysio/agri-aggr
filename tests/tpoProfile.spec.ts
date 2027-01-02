import { describe, expect, test } from 'vitest'
import {
  autoTick,
  computeTpo,
  niceTick,
  tpoLetter
} from '../src/utils/tpoProfile'

describe('computeTpo', () => {
  test('one period per bar, covering low..high', () => {
    const p = computeTpo(
      [
        { low: 10, high: 12 },
        { low: 11, high: 13 }
      ],
      1
    )

    expect(p.levels.map(l => l.price)).toEqual([10, 11, 12, 13])
    expect(p.levels.map(l => l.periods)).toEqual([[0], [0, 1], [0, 1], [1]])
    expect(p.maxCount).toBe(2)
    expect(p.periods).toBe(2)
  })

  test('unquoted bars (no low/high) are skipped, not filled', () => {
    const p = computeTpo(
      [
        { low: 10, high: 11 },
        {} as any,
        { low: null, high: null },
        { low: 10, high: 11 }
      ],
      1
    )

    expect(p.periods).toBe(2)
    expect(p.levels[0].periods).toEqual([0, 1])
  })

  test('low > high (Bologna two qualities) covers [min, max]', () => {
    const p = computeTpo([{ low: 12, high: 10 }], 1)

    expect(p.levels.map(l => l.price)).toEqual([10, 11, 12])
  })

  test('single value bar fills one level', () => {
    const p = computeTpo([{ low: 249.4, high: 249.4 }], 1)

    expect(p.levels).toHaveLength(1)
    expect(p.levels[0].price).toBe(249)
  })

  test('float ticks: no extra levels, clean prices', () => {
    const p = computeTpo([{ low: 0.3, high: 0.6 }], 0.1)

    expect(p.levels.map(l => l.price)).toEqual([0.3, 0.4, 0.5, 0.6])
  })

  test('POC and value area', () => {
    const bars = [
      { low: 10, high: 14 },
      { low: 11, high: 13 },
      { low: 12, high: 12 },
      { low: 12, high: 12 }
    ]
    const p = computeTpo(bars, 1)

    expect(p.poc).toBe(12)
    expect(p.vaLow).toBeLessThanOrEqual(12)
    expect(p.vaHigh).toBeGreaterThanOrEqual(12)
  })

  test('empty input gives null', () => {
    expect(computeTpo([], 1)).toBeNull()
  })
})

describe('computeTpo extremes', () => {
  const prices = (low: number, high: number, tick: number) =>
    computeTpo([{ low, high }], tick).levels.map(l => l.price)

  test('the published low and high are both counted', () => {
    expect(prices(255, 256, 1)).toEqual([255, 256])
    expect(prices(525, 530, 2.5)).toEqual([525, 527.5, 530])
  })

  test('prices off the grid go to the nearest level', () => {
    expect(prices(525, 531, 2.5)).toEqual([525, 527.5, 530])
    expect(prices(525, 532, 2.5)).toEqual([525, 527.5, 530, 532.5])
  })

  test('a single value meets the bars that reach it', () => {
    const p = computeTpo(
      [
        { low: 525, high: 530 },
        { low: 530, high: 530 }
      ],
      2.5
    )

    expect(p.poc).toBe(530)
    expect(p.maxCount).toBe(2)
  })

  test('value area grows evenly around the POC on equal counts', () => {
    const p = computeTpo([{ low: 0, high: 10 }], 1)

    expect([p.vaLow, p.poc, p.vaHigh]).toEqual([2, 5, 9])
  })
})

describe('autoTick', () => {
  test('uses the real range, also with low > high', () => {
    expect(autoTick([{ low: 300, high: 250 }])).toBe(2)
  })

  test('constant price: the level falls on the price', () => {
    const bars = [{ low: 0.35, high: 0.35 }]

    expect(computeTpo(bars, autoTick(bars)).poc).toBe(0.35)
  })
})

describe('helpers', () => {
  test('niceTick', () => {
    expect(niceTick(100, 40)).toBe(2.5)
    expect(niceTick(0, 40)).toBe(1)
  })

  test('letters wrap after 52 periods', () => {
    expect(tpoLetter(0)).toBe('A')
    expect(tpoLetter(26)).toBe('a')
    expect(tpoLetter(52)).toBe('A')
  })
})
