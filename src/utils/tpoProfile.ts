/**
 * TPO / Market Profile on weekly (or coarser) agri bars.
 *
 * The source only gives a low/high per bar, no intraday and no volume: each
 * bar is ONE period (one letter) covering every price level between its low
 * and high. The per-level count is therefore the number of bars whose range
 * overlaps the level, NOT time traded: POC and value area are a proxy.
 * Bars without a quotation are skipped (no letter, no forward-fill).
 */

export interface TpoBar {
  time: number
  low: number
  high: number
}

export interface TpoLevel {
  price: number // lower edge of the level (index * tick)
  periods: number[] // indexes (in the input order, valid bars only) covering it
}

export interface TpoProfile {
  tick: number
  levels: TpoLevel[] // ascending price, contiguous from the lowest to the highest
  maxCount: number
  poc: number // price of the level with the most periods
  vaLow: number
  vaHigh: number
  periods: number // valid bars used
}

export const TPO_LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

export function tpoLetter(index: number) {
  return TPO_LETTERS[
    ((index % TPO_LETTERS.length) + TPO_LETTERS.length) % TPO_LETTERS.length
  ]
}

/**
 * "Round" step (1, 2, 2.5, 5 x 10^n) giving about `targetLevels` levels over `range`
 */
export function niceTick(range: number, targetLevels = 40) {
  if (!(range > 0) || !(targetLevels > 0)) {
    return 1
  }

  const raw = range / targetLevels
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / pow

  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow
}

/**
 * Bologna has rows with low > high (two qualities): coverage uses [min, max],
 * the values are not swapped in the data itself.
 */
function validRange(bar: { low?: number; high?: number }) {
  const a = bar && bar.low
  const b = bar && bar.high

  if (typeof a !== 'number' || typeof b !== 'number' || isNaN(a) || isNaN(b)) {
    return null
  }

  return a <= b ? [a, b] : [b, a]
}

const levelIndex = (price: number, tick: number) =>
  Math.floor(price / tick + 1e-9)

/**
 * Highest level of a bar. A high exactly on a grid line does not open the
 * level above it (that cell would sit entirely over the real maximum); a
 * single-value bar (low == high) keeps its one level.
 */
function topLevelIndex(lo: number, hi: number, tick: number) {
  const x = hi / tick
  const r = Math.round(x)

  if (hi > lo && Math.abs(x - r) < 1e-9) {
    return Math.max(r - 1, levelIndex(lo, tick))
  }

  return levelIndex(hi, tick)
}

export function computeTpo(
  bars: { low?: number; high?: number }[],
  tick: number,
  valueAreaRatio = 0.7
): TpoProfile | null {
  if (!(tick > 0)) {
    throw new Error('tick must be > 0')
  }

  const ranges: number[][] = []

  for (const bar of bars) {
    const range = validRange(bar)

    if (range) {
      ranges.push(range)
    }
  }

  if (!ranges.length) {
    return null
  }

  let first = Infinity
  let last = -Infinity

  for (const [lo, hi] of ranges) {
    first = Math.min(first, levelIndex(lo, tick))
    last = Math.max(last, topLevelIndex(lo, hi, tick))
  }

  const levels: TpoLevel[] = []

  for (let i = first; i <= last; i++) {
    levels.push({ price: i * tick, periods: [] })
  }

  ranges.forEach(([lo, hi], period) => {
    for (let i = levelIndex(lo, tick); i <= topLevelIndex(lo, hi, tick); i++) {
      levels[i - first].periods.push(period)
    }
  })

  let maxCount = 0
  let total = 0

  for (const level of levels) {
    maxCount = Math.max(maxCount, level.periods.length)
    total += level.periods.length
  }

  // ties: the level closest to the middle of the profile
  const middle = (levels.length - 1) / 2
  let pocIndex = 0

  levels.forEach((level, i) => {
    if (
      level.periods.length === maxCount &&
      (levels[pocIndex].periods.length < maxCount ||
        Math.abs(i - middle) < Math.abs(pocIndex - middle))
    ) {
      pocIndex = i
    }
  })

  // value area: grow from the POC towards the side with more periods
  let lo = pocIndex
  let hi = pocIndex
  let acc = levels[pocIndex].periods.length

  while (acc < total * valueAreaRatio && (lo > 0 || hi < levels.length - 1)) {
    const below = lo > 0 ? levels[lo - 1].periods.length : -1
    const above = hi < levels.length - 1 ? levels[hi + 1].periods.length : -1

    if (above >= below) {
      hi++
      acc += above
    } else {
      lo--
      acc += below
    }
  }

  return {
    tick,
    levels,
    maxCount,
    poc: levels[pocIndex].price,
    vaLow: levels[lo].price,
    vaHigh: levels[hi].price,
    periods: ranges.length
  }
}
