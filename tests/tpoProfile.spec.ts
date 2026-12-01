import { describe, expect, test } from 'vitest'
import { computeTpo, niceTick, tpoLetter } from '../src/utils/tpoProfile'

describe('computeTpo', () => {
  test('one period per bar, covering low..high', () => {
    const p = computeTpo(
      [
        { low: 10, high: 12 },
        { low: 11, high: 13 }
      ],
      1
    )

    expect(p.levels.map(l => l.price)).toEqual([10, 11, 12])
    expect(p.levels.map(l => l.periods)).toEqual([[0], [0, 1], [1]])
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

    expect(p.levels.map(l => l.price)).toEqual([10, 11])
  })

  test('single value bar fills one level', () => {
    const p = computeTpo([{ low: 249.5, high: 249.5 }], 1)

    expect(p.levels).toHaveLength(1)
    expect(p.levels[0].price).toBe(249)
  })

  test('float ticks do not leak extra levels', () => {
    const p = computeTpo([{ low: 0.3, high: 0.6 }], 0.1)

    expect(p.levels.map(l => Math.round(l.price * 10))).toEqual([3, 4, 5])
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
  test('high on a grid line does not open the level above', () => {
    const p = computeTpo([{ low: 525, high: 530 }], 2.5)

    expect(p.levels.map(l => l.price)).toEqual([525, 527.5])
  })

  test('high off the grid is in its own level', () => {
    const p = computeTpo([{ low: 525, high: 531 }], 2.5)

    expect(p.levels.map(l => l.price)).toEqual([525, 527.5, 530])
  })

  test('single value on a grid line keeps one level', () => {
    const p = computeTpo([{ low: 530, high: 530 }], 2.5)

    expect(p.levels.map(l => l.price)).toEqual([530])
  })

  test('low on the grid is unchanged', () => {
    const p = computeTpo([{ low: 527.5, high: 528 }], 2.5)

    expect(p.levels.map(l => l.price)).toEqual([527.5])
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
