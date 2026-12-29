/**
 * Pure computations on raw agri series ([date, low, high] from
 * agri/fetchSeries). Every number must be traceable to CSV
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

export type BandEffect = 'none' | 'pulse' | 'wave' | 'shimmer' | 'flash'

export interface ChangeBand {
  id: string
  minPct: number // threshold on |change %|
  upColor: string
  downColor: string
  effect: BandEffect
}

/**
 * Band of a % change: the one with the highest minPct <= |pct|, or null.
 * The % is rounded to 2 decimals first, as shown in the watchlist, so that a
 * row showing +3,00% always reaches the 3% band.
 */
export function pickBand(
  pct: number | null,
  bands: ChangeBand[]
): ChangeBand | null {
  if (pct === null || !isFinite(pct)) {
    return null
  }

  const value = Math.round(Math.abs(pct) * 100) / 100
  let picked: ChangeBand | null = null

  for (const band of bands) {
    if (value >= band.minPct && (!picked || band.minPct > picked.minPct)) {
      picked = band
    }
  }

  return picked
}

/**
 * ISO 8601 week of a YYYY-MM-DD date (weeks start on monday, week 1 contains
 * the first thursday of the year). Each product has at most one observation
 * per ISO week (verified on both exchanges), so the ISO week is a safe key.
 */
export function isoWeekOf(date: string): { year: number; week: number } {
  const [y, m, d] = date.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d))
  const weekday = (day.getUTCDay() + 6) % 7 // 0 = monday

  // thursday of the same ISO week decides the ISO year
  day.setUTCDate(day.getUTCDate() - weekday + 3)

  const year = day.getUTCFullYear()
  const firstThursday = new Date(Date.UTC(year, 0, 4))
  firstThursday.setUTCDate(
    firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3
  )

  return {
    year,
    week: 1 + Math.round((day.getTime() - firstThursday.getTime()) / 604800000)
  }
}

/**
 * First ISO week of each month (approximate, fixed: the week containing the
 * 1st of the month varies by ±1 between years). Used to start the seasonal
 * year, e.g. october (week 40) for products harvested in autumn.
 */
export const MONTH_START_WEEKS = [1, 5, 9, 14, 18, 22, 27, 31, 36, 40, 44, 48]

export interface SeasonPoint {
  week: number // ISO week
  date: string // publication date
  price: number // price (low, high or midpoint)
  value: number // plotted value: price, or index base 100
}

export interface Season {
  year: number // ISO year in which the season starts
  label: string // "2025" or "2025/26"
  points: { [week: number]: SeasonPoint }
  n: number // quoted observations in the season
  base: SeasonPoint | null // first quoted observation (base 100 when indexed)
}

export interface SeasonWeekStats {
  week: number
  n: number // past seasons quoted in this week
  min: number
  max: number
  p10: number
  p90: number
  median: number
  values: number[] // sorted, one per past season
}

export interface SeasonalPosition {
  point: SeasonPoint
  season: string
  n: number // past seasons compared (same ISO week)
  below: number // past seasons with a lower value
  equal: number
  rank: number // percentile rank 0..100: (below + equal / 2) / n
  median: number
  vsMedianPct: number | null
}

export interface Seasonality {
  startWeek: number
  order: number[] // ISO weeks in seasonal order (x axis)
  seasons: Season[] // most recent first
  last: Season | null // season of the most recent observation
  history: Season[] // seasons used for the statistics (last excluded)
  stats: { [week: number]: SeasonWeekStats }
  position: SeasonalPosition | null
}

/**
 * Quantile of a sorted array, linear interpolation between closest ranks
 * (same as numpy/R type 7).
 */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) {
    return null
  }

  const position = (sorted.length - 1) * q
  const lower = Math.floor(position)
  const upper = Math.ceil(position)

  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

/**
 * Seasonal profile by ISO week: one line per season, statistics of past
 * seasons for each week, position of the latest observation.
 *
 * - The seasonal year starts at ISO week `startWeek` (1 = calendar year).
 * - No fill: an unquoted week has no point and does not enter the statistics.
 * - The most recent season is excluded from the statistics, so it is compared
 *   with the history and not with itself.
 * - `indexed`: value = price / first quoted price of the season * 100
 *   (derived, shows the shape of the season independently of the level).
 * - `historySeasons`: use only the N seasons before the last one (null = all).
 */
export function computeSeasonality(
  points: RawPoint[],
  {
    field = 'mid' as PriceField,
    startWeek = 1,
    indexed = false,
    historySeasons = null as number | null
  } = {}
): Seasonality {
  const order = []

  for (let i = 0; i < 53; i++) {
    order.push(((startWeek - 1 + i) % 53) + 1)
  }

  const sorted = points
    .slice()
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))

  const byYear: { [year: number]: Season } = {}

  for (const [date, low, high] of sorted) {
    const price = observationValue(low, high, field)

    if (price === null) {
      continue
    }

    const iso = isoWeekOf(date)
    const year = iso.week >= startWeek ? iso.year : iso.year - 1

    if (!byYear[year]) {
      byYear[year] = {
        year,
        label:
          startWeek === 1
            ? year.toString()
            : `${year}/${((year + 1) % 100).toString().padStart(2, '0')}`,
        points: {},
        n: 0,
        base: null
      }
    }

    const season = byYear[year]
    const point: SeasonPoint = { week: iso.week, date, price, value: price }

    if (season.points[iso.week]) {
      throw new Error(
        `two observations in ISO week ${iso.week} (${season.points[iso.week].date}, ${date})`
      )
    }

    season.points[iso.week] = point
    season.n++

    if (!season.base) {
      season.base = point
    }
  }

  const seasons = Object.keys(byYear)
    .map(year => byYear[year] as Season)
    .sort((a, b) => b.year - a.year)

  if (indexed) {
    for (const season of seasons) {
      for (const week in season.points) {
        const point = season.points[week]
        point.value = season.base.price
          ? (point.price / season.base.price) * 100
          : null
      }
    }
  }

  const last = seasons.length ? seasons[0] : null
  let history = seasons.slice(1)

  if (historySeasons !== null) {
    history = history.slice(0, historySeasons)
  }

  const stats: Seasonality['stats'] = {}

  for (const week of order) {
    const values = history
      .map(season => season.points[week])
      .filter(point => point && point.value !== null)
      .map(point => point.value)
      .sort((a, b) => a - b)

    if (!values.length) {
      continue
    }

    stats[week] = {
      week,
      n: values.length,
      min: values[0],
      max: values[values.length - 1],
      p10: quantile(values, 0.1),
      p90: quantile(values, 0.9),
      median: quantile(values, 0.5),
      values
    }
  }

  let position: SeasonalPosition = null

  if (last) {
    const lastPoint = sorted.length
      ? Object.values(last.points).sort((a, b) =>
          a.date < b.date ? 1 : a.date > b.date ? -1 : 0
        )[0]
      : null
    const weekStats = lastPoint && stats[lastPoint.week]

    if (weekStats && lastPoint.value !== null) {
      const below = weekStats.values.filter(v => v < lastPoint.value).length
      const equal = weekStats.values.filter(v => v === lastPoint.value).length

      position = {
        point: lastPoint,
        season: last.label,
        n: weekStats.n,
        below,
        equal,
        rank: ((below + equal / 2) / weekStats.n) * 100,
        median: weekStats.median,
        vsMedianPct: weekStats.median
          ? (lastPoint.value / weekStats.median - 1) * 100
          : null
      }
    }
  }

  return { startWeek, order, seasons, last, history, stats, position }
}

export type StoragePeriod = 'week' | 'month'

/**
 * Storage contract of one product, entered by the user (not exchange data).
 * Dates are day-month ("MM-DD") repeated every campaign:
 * delivery (start) -> free storage -> paid from `payFrom` -> sell by `sellBy`.
 */
export interface StorageTerms {
  start: string // MM-DD delivery at harvest, campaign start
  payFrom: string // MM-DD storage is paid from this day (included)
  sellBy: string // MM-DD last day to sell (included)
  cost: number // EUR per unit of the product (e.g. per t) per period
  period: StoragePeriod
}

const DAY_MS = 86400000

function dayNumber(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

function dateOfDay(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

/** First date >= `from` (YYYY-MM-DD) with the given MM-DD */
function nextDayMonth(from: string, monthDay: string) {
  const year = +from.slice(0, 4)
  const candidate = `${year}-${monthDay}`

  return candidate >= from ? candidate : `${year + 1}-${monthDay}`
}

export function isValidMonthDay(monthDay: string) {
  if (!/^\d\d-\d\d$/.test(monthDay)) {
    return false
  }

  const [m, d] = monthDay.split('-').map(Number)
  // 2001: not a leap year, 29 february is refused (not every year has it)
  const date = new Date(Date.UTC(2001, m - 1, d))

  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export interface CampaignDates {
  start: string
  payFrom: string
  sellBy: string
}

/** Dates of the campaign starting in `year` (payFrom >= start, sellBy >= payFrom) */
export function campaignDates(
  terms: StorageTerms,
  year: number
): CampaignDates {
  const start = `${year}-${terms.start}`
  const payFrom = nextDayMonth(start, terms.payFrom)
  const sellBy = nextDayMonth(payFrom, terms.sellBy)

  if (sellBy >= `${year + 1}-${terms.start}`) {
    throw new Error(
      'dalla consegna alla data limite non può passare più di un anno'
    )
  }

  return { start, payFrom, sellBy }
}

/**
 * Storage paid when selling on `date`. Nothing before `payFrom`; from then on
 * every started period is paid in full: weeks of 7 days counted from
 * `payFrom`, months counted from the day of month of `payFrom`.
 */
export function storageCost(
  terms: StorageTerms,
  payFrom: string,
  date: string
): { periods: number; cost: number } {
  if (date < payFrom) {
    return { periods: 0, cost: 0 }
  }

  let periods: number

  if (terms.period === 'week') {
    periods = Math.floor((dayNumber(date) - dayNumber(payFrom)) / 7) + 1
  } else {
    const [py, pm, pd] = payFrom.split('-').map(Number)
    const [y, m, d] = date.split('-').map(Number)

    periods = (y - py) * 12 + (m - pm) + (d >= pd ? 1 : 0)
  }

  return { periods, cost: periods * terms.cost }
}

/** Monday of the ISO week of a date, as a day number */
function isoMonday(date: string) {
  const day = dayNumber(date)
  const weekday = (new Date(day * DAY_MS).getUTCDay() + 6) % 7

  return day - weekday
}

export interface StorageSale {
  date: string
  week: number // ISO weeks since the week of the delivery date (x axis)
  price: number
  periods: number // storage periods paid
  cost: number // storage paid, EUR per unit
  net: number // price - cost
  gain: number // net - price at delivery
  gainPct: number | null
}

export interface StorageCampaign {
  year: number
  label: string // "2025/26" (or "2025" when the campaign ends the same year)
  dates: CampaignDates
  status: 'complete' | 'ongoing' | 'truncated' | 'late'
  delivery: StorageSale // first quotation on/after the delivery date
  deliveryGapDays: number // delivery quotation - delivery date
  sales: StorageSale[] // every quotation from delivery to sellBy
  best: StorageSale // highest gain (earliest on ties)
  deadline: StorageSale // last quotation on/before sellBy (forced sale)
  deadlineGapDays: number // sellBy - last quotation (product not quoted until sellBy)
}

/** Delivery quoted later than this: not a price at delivery any more */
export const LATE_DELIVERY_DAYS = 60

export interface StorageWeekStats {
  week: number
  n: number
  min: number
  max: number
  median: number
  positive: number // campaigns with gain > 0 if sold this week
}

export interface StorageAnalysis {
  campaigns: StorageCampaign[] // most recent first
  complete: StorageCampaign[] // used for the statistics
  stats: { [week: number]: StorageWeekStats }
  payFromWeek: number // weeks from delivery, latest campaign
  sellByWeek: number
}

/**
 * Sell at delivery or store? For every campaign (one per year) compares the
 * price at delivery with the net price (price - storage paid) of every later
 * quotation until the sell-by date.
 *
 * - Sales happen only on quoted weeks, at the publication date (no fill).
 * - Delivery price = first quotation on/after the delivery date: products that
 *   disappear from the list reappear at harvest, possibly after that date.
 * - Statistics use only complete campaigns: not `ongoing` (sell-by date after
 *   `lastDate`, the latest list of the exchange: a product may have been dropped
 *   before), nor `truncated` (data start after the delivery date), nor `late`
 *   (first quotation more than LATE_DELIVERY_DAYS after the delivery date).
 */
export function computeStorage(
  points: RawPoint[],
  terms: StorageTerms,
  field: PriceField = 'mid',
  lastDate?: string
): StorageAnalysis {
  const quoted = points
    .map(([date, low, high]) => ({
      date,
      price: observationValue(low, high, field)
    }))
    .filter(o => o.price !== null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))

  const campaigns: StorageCampaign[] = []

  if (!quoted.length) {
    return {
      campaigns,
      complete: [],
      stats: {},
      payFromWeek: null,
      sellByWeek: null
    }
  }

  const firstDate = quoted[0].date
  const lastQuoted = quoted[quoted.length - 1].date
  const dataEnd = lastDate > lastQuoted ? lastDate : lastQuoted
  const firstYear = +firstDate.slice(0, 4) - 1
  const lastYear = +lastQuoted.slice(0, 4)

  for (let year = firstYear; year <= lastYear; year++) {
    const dates = campaignDates(terms, year)
    const inCampaign = quoted.filter(
      o => o.date >= dates.start && o.date <= dates.sellBy
    )

    if (!inCampaign.length) {
      continue
    }

    const origin = isoMonday(dates.start)
    const deliveryPrice = inCampaign[0].price

    const sales: StorageSale[] = inCampaign.map(o => {
      const { periods, cost } = storageCost(terms, dates.payFrom, o.date)
      const net = o.price - cost

      return {
        date: o.date,
        week: (isoMonday(o.date) - origin) / 7,
        price: o.price,
        periods,
        cost,
        net,
        gain: net - deliveryPrice,
        gainPct: deliveryPrice
          ? ((net - deliveryPrice) / deliveryPrice) * 100
          : null
      }
    })

    let best = sales[0]

    for (const sale of sales) {
      if (sale.gain > best.gain) {
        best = sale
      }
    }

    const deadline = sales[sales.length - 1]
    const endYear = +dates.sellBy.slice(0, 4)
    const deliveryGapDays = dayNumber(sales[0].date) - dayNumber(dates.start)

    campaigns.push({
      year,
      label:
        endYear === year
          ? `${year}`
          : `${year}/${(endYear % 100).toString().padStart(2, '0')}`,
      dates,
      status:
        firstDate > dates.start
          ? 'truncated'
          : dataEnd < dates.sellBy
            ? 'ongoing'
            : deliveryGapDays > LATE_DELIVERY_DAYS
              ? 'late'
              : 'complete',
      delivery: sales[0],
      deliveryGapDays,
      sales,
      best,
      deadline,
      deadlineGapDays: dayNumber(dates.sellBy) - dayNumber(deadline.date)
    })
  }

  campaigns.reverse()

  const complete = campaigns.filter(c => c.status === 'complete')
  const stats: StorageAnalysis['stats'] = {}
  const byWeek: { [week: number]: number[] } = {}

  for (const campaign of complete) {
    for (const sale of campaign.sales) {
      if (!byWeek[sale.week]) {
        byWeek[sale.week] = []
      }

      byWeek[sale.week].push(sale.gain)
    }
  }

  for (const week in byWeek) {
    const values = byWeek[week].sort((a, b) => a - b)

    stats[week] = {
      week: +week,
      n: values.length,
      min: values[0],
      max: values[values.length - 1],
      median: quantile(values, 0.5),
      positive: values.filter(v => v > 0).length
    }
  }

  const reference = campaigns.length ? campaigns[0].dates : null
  const weeksFrom = (date: string) =>
    reference ? (isoMonday(date) - isoMonday(reference.start)) / 7 : null

  return {
    campaigns,
    complete,
    stats,
    payFromWeek: reference ? weeksFrom(reference.payFrom) : null,
    sellByWeek: reference ? weeksFrom(reference.sellBy) : null
  }
}

export type ThresholdUnit = 'eur' | 'pct'

/** Sell rule entered by the user. Thresholds are relative to the production cost. */
export interface StrategyParams {
  productionCost: number // EUR per unit of the product
  takeProfit: number | null // sell when net >= cost + tp (eur) or cost * (1 + tp/100)
  takeProfitUnit: ThresholdUnit
  stopLoss: number | null // sell when net <= cost - sl (eur) or cost * (1 - sl/100)
  stopLossUnit: ThresholdUnit
}

export type ExitReason = 'tp' | 'sl' | 'deadline' | 'open'

export interface StrategyResult {
  campaign: StorageCampaign
  exit: StorageSale
  reason: ExitReason // open: campaign still running, no trigger yet
  margin: number // exit net - production cost
  marginPct: number | null
  vsDelivery: number // exit net - price at delivery
  vsBest: number // exit net - best net of the campaign (hindsight)
}

export interface StrategySummary {
  n: number // complete campaigns
  reasons: { tp: number; sl: number; deadline: number }
  marginMean: number
  marginMedian: number
  marginWorst: number
  lossCount: number // margin < 0
  vsDeliveryMean: number
  vsDeliveryMedian: number
  beatDelivery: number // campaigns where vsDelivery > 0
}

export function strategyLevels(params: StrategyParams) {
  const { productionCost: cost } = params
  const tp = params.takeProfit
  const sl = params.stopLoss

  return {
    takeProfit:
      tp === null
        ? null
        : params.takeProfitUnit === 'pct'
          ? cost * (1 + tp / 100)
          : cost + tp,
    stopLoss:
      sl === null
        ? null
        : params.stopLossUnit === 'pct'
          ? cost * (1 - sl / 100)
          : cost - sl
  }
}

/**
 * Applies a sell rule to every campaign of a storage analysis: walk the
 * quotations in order (delivery included) and sell at the first one whose
 * net price (price - storage paid) reaches the take profit or falls to the
 * stop loss; otherwise sell at the sell-by deadline. Weekly prices only (no
 * intraday): the exit is the quotation, not the threshold. If both levels
 * are met the stop loss wins (conservative).
 */
export function simulateStrategy(
  analysis: StorageAnalysis,
  params: StrategyParams
): { results: StrategyResult[]; summary: StrategySummary } {
  const levels = strategyLevels(params)
  const cost = params.productionCost

  const results = analysis.campaigns.map((campaign): StrategyResult => {
    let exit: StorageSale = null
    let reason: ExitReason = null

    for (const sale of campaign.sales) {
      if (levels.stopLoss !== null && sale.net <= levels.stopLoss) {
        exit = sale
        reason = 'sl'
        break
      }

      if (levels.takeProfit !== null && sale.net >= levels.takeProfit) {
        exit = sale
        reason = 'tp'
        break
      }
    }

    if (!exit) {
      exit = campaign.sales[campaign.sales.length - 1]
      reason = campaign.status === 'ongoing' ? 'open' : 'deadline'
    }

    return {
      campaign,
      exit,
      reason,
      margin: exit.net - cost,
      marginPct: cost ? ((exit.net - cost) / cost) * 100 : null,
      vsDelivery: exit.net - campaign.delivery.price,
      vsBest: exit.net - campaign.best.net
    }
  })

  const done = results.filter(r => r.campaign.status === 'complete')
  const margins = done.map(r => r.margin).sort((a, b) => a - b)
  const deltas = done.map(r => r.vsDelivery).sort((a, b) => a - b)
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const reasons = { tp: 0, sl: 0, deadline: 0 }

  for (const r of done) {
    reasons[r.reason as 'tp' | 'sl' | 'deadline']++
  }

  return {
    results,
    summary: {
      n: done.length,
      reasons,
      marginMean: done.length ? mean(margins) : null,
      marginMedian: done.length ? quantile(margins, 0.5) : null,
      marginWorst: done.length ? margins[0] : null,
      lossCount: margins.filter(m => m < 0).length,
      vsDeliveryMean: done.length ? mean(deltas) : null,
      vsDeliveryMedian: done.length ? quantile(deltas, 0.5) : null,
      beatDelivery: deltas.filter(d => d > 0).length
    }
  }
}

/** Calendar date of a week offset in the latest campaign (axis labels) */
export function campaignWeekDate(analysis: StorageAnalysis, week: number) {
  const reference = analysis.campaigns[0].dates.start
  return dateOfDay(isoMonday(reference) + week * 7)
}

export const MAP_LAGS = [1, 4, 13, 52]

export interface LagChange {
  weeks: number
  weekOf: string // monday of the ISO week compared (YYYY-MM-DD)
  reference: Observation | null // quotation of that ISO week, null if none
  abs: number | null
  pct: number | null
}

export interface ProductChanges {
  last: Observation
  changes: LagChange[]
}

/**
 * Changes of the last quoted price vs the quotation of the ISO week exactly
 * `weeks` weeks before (one per ISO week at most). If that week is not quoted
 * the change is null: never compared with a nearby week.
 */
export function computeLagChanges(
  points: RawPoint[],
  field: PriceField = 'mid',
  lags: number[] = MAP_LAGS
): ProductChanges | null {
  const byMonday: { [day: number]: Observation } = {}
  let last: Observation = null

  for (const [date, low, high] of points) {
    const value = observationValue(low, high, field)

    if (value === null) {
      continue
    }

    byMonday[isoMonday(date)] = { date, value }

    if (!last || date > last.date) {
      last = { date, value }
    }
  }

  if (!last) {
    return null
  }

  const lastMonday = isoMonday(last.date)

  return {
    last,
    changes: lags.map(weeks => {
      const monday = lastMonday - weeks * 7
      const reference = byMonday[monday] || null

      return {
        weeks,
        weekOf: dateOfDay(monday),
        reference,
        abs: reference ? last.value - reference.value : null,
        pct:
          reference && reference.value !== 0
            ? (last.value / reference.value - 1) * 100
            : null
      }
    })
  }
}

export interface BulletinProduct {
  market: string
  current: RawPoint | null
  previous: RawPoint | null
  last_before: RawPoint | null
}

export interface BulletinChange {
  market: string
  current: Observation
  previous: Observation
  abs: number
  pct: number | null
}

export interface BulletinSummary {
  changed: BulletinChange[] // quoted in both, different value (pct desc)
  unchanged: BulletinChange[] // quoted in both, same value
  back: {
    market: string
    current: Observation
    lastBefore: Observation | null // null = first quotation ever
    weeksAway: number | null // ISO weeks since lastBefore
  }[]
  out: { market: string; previous: Observation }[] // not quoted any more
  // every product quoted in both bulletins has the same low AND high:
  // possibly a provisional bulletin republished later (seen at Verona)
  identical: boolean
}

/**
 * Compare one bulletin with the previous one (/agri/bulletin/:borsa rows).
 * Only quoted rows are passed by the server; nothing is filled.
 */
export function summarizeBulletin(
  products: BulletinProduct[],
  field: PriceField = 'mid',
  identicalMin = 10
): BulletinSummary {
  const summary: BulletinSummary = {
    changed: [],
    unchanged: [],
    back: [],
    out: [],
    identical: false
  }
  let both = 0
  let sameRaw = 0

  const toObservation = (row: RawPoint): Observation => {
    const value = row ? observationValue(row[1], row[2], field) : null
    return value === null ? null : { date: row[0], value }
  }

  for (const product of products) {
    const current = toObservation(product.current)
    const previous = toObservation(product.previous)

    if (current && previous) {
      both++

      if (
        product.current[1] === product.previous[1] &&
        product.current[2] === product.previous[2]
      ) {
        sameRaw++
      }

      const change: BulletinChange = {
        market: product.market,
        current,
        previous,
        abs: current.value - previous.value,
        pct:
          previous.value !== 0
            ? (current.value / previous.value - 1) * 100
            : null
      }

      if (change.abs === 0) {
        summary.unchanged.push(change)
      } else {
        summary.changed.push(change)
      }
    } else if (current) {
      const lastBefore = toObservation(product.last_before)

      summary.back.push({
        market: product.market,
        current,
        lastBefore,
        weeksAway: lastBefore
          ? (isoMonday(current.date) - isoMonday(lastBefore.date)) / 7
          : null
      })
    } else if (previous) {
      summary.out.push({ market: product.market, previous })
    }
  }

  summary.changed.sort(
    (a, b) =>
      (b.pct === null ? -Infinity : b.pct) -
      (a.pct === null ? -Infinity : a.pct)
  )
  summary.identical = both >= identicalMin && sameRaw === both

  return summary
}
