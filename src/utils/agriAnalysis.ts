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
