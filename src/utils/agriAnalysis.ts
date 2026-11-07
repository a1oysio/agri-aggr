/**
 * Pure computations on raw agri series ([date, low, high] from
 * aggr-server /agri/series/:market). Every number must be traceable to CSV
 * rows: functions return the observations they used.
 */

export type RawPoint = [string, number | null, number | null]

export type PriceField = 'mid' | 'low' | 'high'

export interface Observation {
  date: string // YYYY-MM-DD as published
  value: number
}

export interface MonthlyReturnCell {
  year: number
  month: number // 1..12
  first: Observation
  last: Observation
  n: number // quoted observations in the month
  pct: number | null // null when n < 2 (nothing to compare)
}

export interface MonthlyReturns {
  years: number[] // most recent first
  cells: { [year: number]: { [month: number]: MonthlyReturnCell } }
  maxAbsPct: number
}

/**
 * Price of one observation, or null when not quoted.
 * Same convention as the chart bars: when only one of low/high is published
 * it is used for both; 'mid' = (low + high) / 2 (derived, not published).
 */
export function observationValue(
  low: number | null,
  high: number | null,
  field: PriceField
): number | null {
  if (low === null && high === null) {
    return null
  }

  const l = low === null ? high : low
  const h = high === null ? low : high

  if (field === 'low') {
    return l
  } else if (field === 'high') {
    return h
  }

  return (l + h) / 2
}

/**
 * % change between the first and the last quoted observation of each
 * calendar month (by publication date). No fill: unquoted weeks are skipped,
 * months with less than 2 quoted observations have pct = null.
 */
export function computeMonthlyReturns(
  points: RawPoint[],
  field: PriceField = 'mid'
): MonthlyReturns {
  const cells: MonthlyReturns['cells'] = {}
  let maxAbsPct = 0

  const sorted = points
    .slice()
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))

  for (const [date, low, high] of sorted) {
    const value = observationValue(low, high, field)

    if (value === null) {
      continue
    }

    const year = +date.slice(0, 4)
    const month = +date.slice(5, 7)

    if (!cells[year]) {
      cells[year] = {}
    }

    const cell = cells[year][month]

    if (!cell) {
      cells[year][month] = {
        year,
        month,
        first: { date, value },
        last: { date, value },
        n: 1,
        pct: null
      }
    } else {
      cell.last = { date, value }
      cell.n++
    }
  }

  for (const year in cells) {
    for (const month in cells[year]) {
      const cell = cells[year][month]

      if (cell.n >= 2 && cell.first.value !== 0) {
        cell.pct = (cell.last.value / cell.first.value - 1) * 100
        maxAbsPct = Math.max(maxAbsPct, Math.abs(cell.pct))
      }
    }
  }

  return {
    years: Object.keys(cells)
      .map(Number)
      .sort((a, b) => b - a),
    cells,
    maxAbsPct
  }
}

export interface QuoteChange {
  last: Observation
  previous: Observation | null
  abs: number | null // last - previous
  pct: number | null // (last / previous - 1) * 100
}

/**
 * Change of the last quoted price vs the previous quoted one (as returned by
 * /agri/latest: unquoted weeks already skipped). Null if not quoted at all.
 */
export function computeQuoteChange(
  last: RawPoint | null,
  previous: RawPoint | null,
  field: PriceField = 'mid'
): QuoteChange | null {
  const lastValue = last ? observationValue(last[1], last[2], field) : null

  if (lastValue === null) {
    return null
  }

  const previousValue = previous
    ? observationValue(previous[1], previous[2], field)
    : null

  const change: QuoteChange = {
    last: { date: last[0], value: lastValue },
    previous:
      previousValue === null
        ? null
        : { date: previous[0], value: previousValue },
    abs: null,
    pct: null
  }

  if (change.previous) {
    change.abs = lastValue - previousValue

    if (previousValue !== 0) {
      change.pct = (lastValue / previousValue - 1) * 100
    }
  }

  return change
}

export interface ProfileBar {
  low: number
  high: number
}

export interface PriceProfileBin {
  index: number // floor(price / binSize)
  from: number // inclusive
  to: number // exclusive
  count: number // bars whose [low, high] touches the bin
}

export interface PriceProfile {
  binSize: number
  bins: PriceProfileBin[] // ascending price, contiguous (count may be 0)
  bars: number // bars used
  total: number // sum of counts
  maxCount: number
  poc: number // index in bins of the point of control
  valueArea: { from: number; to: number } // indexes in bins (inclusive)
  valueAreaCount: number
}

// above this the bins are too thin to be readable: binSize is enlarged
export const PROFILE_MAX_BINS = 400

const EPSILON = 1e-9

/**
 * Smallest 1 / 2 / 2.5 / 5 × 10^k step >= value
 */
export function niceStep(value: number): number {
  if (!(value > 0) || !isFinite(value)) {
    return 1
  }

  const magnitude = Math.pow(10, Math.floor(Math.log10(value)))

  for (const multiplier of [1, 2, 2.5, 5, 10]) {
    const step = multiplier * magnitude

    if (step >= value * (1 - EPSILON)) {
      return step
    }
  }

  return 10 * magnitude
}

function binIndex(price: number, binSize: number) {
  return Math.floor(price / binSize + EPSILON)
}

/**
 * Price profile (TPO-like, no volumes): for every price bin, the number of
 * bars whose published range [low, high] touches it. Each bar is one
 * observation at the chart grouping (weekly or aggregated bars). Bars without
 * a price must not be passed (no fill). low > high (Bologna: two qualities)
 * is treated as the range between the two values.
 *
 * binSize: fixed bin size, or null/0 for automatic (~targetBins bins).
 * valueArea: share of the total count around the POC (0.7 = 70%).
 */
export function computePriceProfile(
  bars: ProfileBar[],
  options: {
    binSize?: number | null
    targetBins?: number
    valueArea?: number
  } = {}
): PriceProfile | null {
  const targetBins = options.targetBins || 30
  const valueAreaShare = options.valueArea || 0.7

  const ranges: [number, number][] = []

  for (const bar of bars) {
    const values = [bar.low, bar.high].filter(
      value => value !== null && value !== undefined && isFinite(value)
    )

    if (!values.length) {
      continue
    }

    ranges.push([Math.min(...values), Math.max(...values)])
  }

  if (!ranges.length) {
    return null
  }

  let min = Infinity
  let max = -Infinity

  for (const [low, high] of ranges) {
    min = Math.min(min, low)
    max = Math.max(max, high)
  }

  let binSize = options.binSize > 0 ? options.binSize : 0

  if (!binSize) {
    binSize =
      max > min
        ? niceStep((max - min) / targetBins)
        : niceStep(Math.abs(max) / 1000 || 1)
  }

  while ((max - min) / binSize + 1 > PROFILE_MAX_BINS) {
    binSize = niceStep(binSize * 1.5)
  }

  const first = binIndex(min, binSize)
  const last = binIndex(max, binSize)
  const counts = new Array(last - first + 1).fill(0)

  for (const [low, high] of ranges) {
    for (let i = binIndex(low, binSize); i <= binIndex(high, binSize); i++) {
      counts[i - first]++
    }
  }

  const bins: PriceProfileBin[] = counts.map((count, i) => ({
    index: first + i,
    from: (first + i) * binSize,
    to: (first + i + 1) * binSize,
    count
  }))

  const total = counts.reduce((sum, count) => sum + count, 0)
  const maxCount = Math.max(...counts)

  // POC: highest count, ties -> closest to the middle of the range, then lower
  const middle = (bins.length - 1) / 2
  let poc = 0

  for (let i = 1; i < bins.length; i++) {
    if (
      counts[i] > counts[poc] ||
      (counts[i] === counts[poc] &&
        Math.abs(i - middle) < Math.abs(poc - middle))
    ) {
      poc = i
    }
  }

  // value area: expand from the POC towards the larger neighbour
  let from = poc
  let to = poc
  let valueAreaCount = counts[poc]
  const target = total * valueAreaShare

  while (
    valueAreaCount < target - EPSILON &&
    (from > 0 || to < bins.length - 1)
  ) {
    const down = from > 0 ? counts[from - 1] : -1
    const up = to < bins.length - 1 ? counts[to + 1] : -1

    if (up >= down) {
      to++
      valueAreaCount += up
    }

    if (down >= up) {
      from--
      valueAreaCount += down
    }
  }

  return {
    binSize,
    bins,
    bars: ranges.length,
    total,
    maxCount,
    poc,
    valueArea: { from, to },
    valueAreaCount
  }
}
