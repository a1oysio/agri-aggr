/**
 * TPO / Market Profile on weekly (or coarser) agri bars.
 *
 * The source only gives a low/high per bar, no intraday and no volume: each
 * bar is ONE period (one letter) covering every price level from its low to
 * its high, both included. A level is centered on its price (+/- half a tick). The per-level count is therefore the number of bars whose range
 * overlaps the level, NOT time traded: POC and value area are a proxy.
 * Bars without a quotation are skipped (no letter, no forward-fill).
 */

export interface TpoBar {
  time: number
  low: number
  high: number
}

export interface TpoLevel {
  price: number // center of the level (index * tick)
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

/** Nearest level: low and high are rounded the same way, both are counted */
const levelIndex = (price: number, tick: number) =>
  Math.round(price / tick + 1e-9)

/**
 * Automatic tick: depends on the prices only, so that resizing the pane does
 * not move the POC. Constant price: a level falls exactly on it.
 */
export function autoTick(bars: { low?: number; high?: number }[]) {
  const prices = bars.flatMap(bar => validRange(bar) || [])
  const max = Math.max(...prices)
  const range = max - Math.min(...prices)

  return range > 0 ? niceTick(range) : max / 100 || 1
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
    last = Math.max(last, levelIndex(hi, tick))
  }

  const levels: TpoLevel[] = []

  for (let i = first; i <= last; i++) {
    // toPrecision: 3 * 0.1 is 0.30000000000000004
    levels.push({ price: Number((i * tick).toPrecision(12)), periods: [] })
  }

  ranges.forEach(([lo, hi], period) => {
    for (let i = levelIndex(lo, tick); i <= levelIndex(hi, tick); i++) {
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

  // value area: grow from the POC towards the side with more periods,
  // on a tie towards the one it has grown less on
  let lo = pocIndex
  let hi = pocIndex
  let acc = levels[pocIndex].periods.length

  while (acc < total * valueAreaRatio && (lo > 0 || hi < levels.length - 1)) {
    const below = lo > 0 ? levels[lo - 1].periods.length : -1
    const above = hi < levels.length - 1 ? levels[hi + 1].periods.length : -1

    if (above > below || (above === below && hi - pocIndex <= pocIndex - lo)) {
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
