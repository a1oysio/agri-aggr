/**
 * In-browser reader of the prezzi-agricoli dataset
 * (https://github.com/a1oysio/prezzi-agricoli), replacing aggr-server.
 *
 * Port of aggr-server src/agri/dataset.js, src/storage/agri.js and
 * src/agri/routes.js: every function returns the same JSON the matching
 * /agri/* endpoint returned (contract: aggr-server/docs/agri-api.md).
 *
 * Data rules (CLAUDE.md §2.2):
 * - an empty low AND high means "not quoted": it never produces a bar;
 * - no forward-fill, no interpolation;
 * - low > high (Bologna, two qualities/origins) is kept as published.
 */

export type AgriPoint = [string, number | null, number | null]

/** Text of a dataset file (path relative to the dataset root), null if missing */
export type FetchText = (path: string) => Promise<string | null>

const DAY = 86400000

// timeframes in ms (same ids as aggr-server and AGRI_TIMEFRAMES)
export const TIMEFRAMES = {
  // bar on the ISO week Monday 00:00 UTC of the observation
  WEEK: 7 * DAY,
  // 2 and 3 weeks: groups of consecutive ISO weeks anchored on MULTIWEEK_ANCHOR
  WEEK2: 14 * DAY,
  WEEK3: 21 * DAY,
  // conventional ids (30d / 90d / 180d / 365d), bars aligned on calendar
  // month / quarter / half-year / year (UTC)
  MONTH: 30 * DAY,
  QUARTER: 90 * DAY,
  SEMESTER: 180 * DAY,
  YEAR: 365 * DAY
}

// first monday after the unix epoch: multi-week bars start on a monday
const MULTIWEEK_ANCHOR = Date.UTC(1970, 0, 5)

export const BAR_COLUMNS = [
  'time',
  'market',
  'open',
  'high',
  'low',
  'close',
  'vbuy',
  'vsell',
  'cbuy',
  'csell',
  'lbuy',
  'lsell',
  // agri specific (ignored by normalizePoints)
  'date', // real date of the last observation in the bar, YYYY-MM-DD
  'n' // number of quoted observations aggregated in the bar
]

/**
 * Minimal RFC 4180 parser (quoted fields, "" escapes, CRLF)
 */
export function parseCsv(text: string): { [key: string]: string }[] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const c = text[i]

    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') {
        i++
      }
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }

  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }

  const header = rows.shift() || []

  return rows
    .filter(r => r.length > 1 || r[0] !== '')
    .map(r =>
      header.reduce((acc, key, index) => {
        acc[key] = r[index] !== undefined ? r[index] : ''
        return acc
      }, {})
    )
}

function parseNumber(value: string): number | null {
  if (value === undefined || value === null || value === '') {
    return null
  }

  const n = Number(value)

  return isNaN(n) ? null : n
}

/** Midnight UTC of a YYYY-MM-DD date, in ms */
export function dateToMs(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Monday 00:00 UTC of the ISO week containing the given time (ms) */
export function isoWeekStart(ms: number) {
  const sinceMonday = (new Date(ms).getUTCDay() + 6) % 7
  return Math.floor(ms / DAY) * DAY - sinceMonday * DAY
}

// monday (YYYY-MM-DD) of the ISO week of a date
function isoMonday(date: string) {
  return new Date(isoWeekStart(dateToMs(date))).toISOString().slice(0, 10)
}

function periodStart(ms: number, timeframe: number) {
  const d = new Date(ms)

  switch (timeframe) {
    case TIMEFRAMES.WEEK:
      return isoWeekStart(ms)
    case TIMEFRAMES.WEEK2:
    case TIMEFRAMES.WEEK3:
      return (
        MULTIWEEK_ANCHOR +
        Math.floor((isoWeekStart(ms) - MULTIWEEK_ANCHOR) / timeframe) *
          timeframe
      )
    case TIMEFRAMES.MONTH:
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
    case TIMEFRAMES.QUARTER:
      return Date.UTC(
        d.getUTCFullYear(),
        Math.floor(d.getUTCMonth() / 3) * 3,
        1
      )
    case TIMEFRAMES.SEMESTER:
      return Date.UTC(
        d.getUTCFullYear(),
        Math.floor(d.getUTCMonth() / 6) * 6,
        1
      )
    case TIMEFRAMES.YEAR:
      return Date.UTC(d.getUTCFullYear(), 0, 1)
    default:
      throw new Error(
        `unsupported timeframe ${timeframe}ms (supported: ${Object.values(
          TIMEFRAMES
        ).join(', ')})`
      )
  }
}

const isQuoted = (row: AgriPoint) => row[1] !== null || row[2] !== null

/**
 * Build bars for one market.
 *
 * Mapping (derived values, documented in the UI):
 * - weekly: low/high as published; open = close = (low + high) / 2
 *   (midpoint, NOT a value published by the source); when only one of
 *   low/high is published it is used for both;
 * - 2w/3w/month/quarter/half-year/year: low = min of lows, high = max of highs,
 *   open = midpoint of the first observation, close = midpoint of the last.
 * Volumes / counts / liquidations are always 0.
 */
export function buildBars(
  market: string,
  points: AgriPoint[],
  timeframe: number
) {
  const bars = []
  let bar = null

  for (const [date, rawLow, rawHigh] of points) {
    if (rawLow === null && rawHigh === null) {
      continue
    }

    const low = rawLow === null ? rawHigh : rawLow
    const high = rawHigh === null ? rawLow : rawHigh
    const time = periodStart(dateToMs(date), timeframe)
    const mid = (low + high) / 2

    if (bar && bar.time === time) {
      bar.low = Math.min(bar.low, low)
      bar.high = Math.max(bar.high, high)
      bar.close = mid
      bar.date = date
      bar.n++
      continue
    }

    bar = { time, low, high, open: mid, close: mid, date, n: 1 }
    bars.push(bar)
  }

  return bars.map(b => [
    b.time / 1000, // seconds, like influx (epoch: 's')
    market,
    b.open,
    b.high,
    b.low,
    b.close,
    0,
    0,
    0,
    0,
    0,
    0,
    b.date,
    b.n
  ])
}

async function loadExchange(fetchText: FetchText, borsa: string) {
  const prefix = borsa.toUpperCase()
  const required = async (file: string) => {
    const text = await fetchText(`${borsa}/${file}`)

    if (text === null) {
      throw new Error(`${borsa}/${file} non trovato`)
    }

    return text
  }

  const [productsText, metaText, exchangeText, revisionsText] =
    await Promise.all([
      required('products.csv'),
      required('meta.json'),
      fetchText(`${borsa}/exchange.json`),
      fetchText(`${borsa}/revisions.csv`)
    ])
  const meta = JSON.parse(metaText)
  const products = {}

  for (const p of parseCsv(productsText)) {
    const levels = p.category_path.split(' > ').map(a => a.trim())

    products[p.code] = {
      market: `${prefix}:${p.code}`,
      borsa,
      code: p.code,
      name: p.name,
      category_path: p.category_path,
      group: levels[0],
      category: levels[levels.length - 1],
      unit: p.unit,
      first: p.first_date,
      last: p.last_date,
      n: parseNumber(p.n_observations),
      n_quoted: parseNumber(p.n_quoted)
    }
  }

  // files can't be listed over HTTP: years come from meta.json
  const years = Object.keys(meta.observations_per_year || {})
    .filter(year => /^\d{4}$/.test(year))
    .sort()

  // a missing prices year is an error (silent holes), averages are optional
  const readSeries = async (sub: string, optional: boolean) => {
    const series: { [code: string]: AgriPoint[] } = {}
    const texts = await Promise.all(
      years.map(year =>
        optional
          ? fetchText(`${borsa}/${sub}/${year}.csv`)
          : required(`${sub}/${year}.csv`)
      )
    )

    for (const text of texts) {
      if (text === null) {
        continue
      }

      for (const r of parseCsv(text)) {
        if (!series[r.code]) {
          series[r.code] = []
        }
        series[r.code].push([r.date, parseNumber(r.low), parseNumber(r.high)])
      }
    }

    for (const code in series) {
      series[code].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    }

    return series
  }

  const [prices, averages] = await Promise.all([
    readSeries('prices', false),
    // Bologna has no averages/
    meta.n_averages ? readSeries('averages', true) : Promise.resolve({})
  ])

  const revisions =
    revisionsText === null
      ? []
      : parseCsv(revisionsText).map(r => ({
          detected_at: r.detected_at,
          issue: parseNumber(r.issue),
          date: r.date,
          code: r.code,
          market: `${prefix}:${r.code}`,
          low_old: parseNumber(r.low_old),
          high_old: parseNumber(r.high_old),
          low_new: parseNumber(r.low_new),
          high_new: parseNumber(r.high_new)
        }))

  return {
    borsa,
    prefix,
    products,
    prices,
    averages: averages as { [code: string]: AgriPoint[] },
    revisions,
    meta,
    exchange: exchangeText === null ? null : JSON.parse(exchangeText),
    bulletinWeeks: null as string[] | null
  }
}

type AgriExchangeData =
  ReturnType<typeof loadExchange> extends Promise<infer T> ? T : never

/**
 * ISO weeks (mondays) with at least one quoted row in the exchange, sorted
 */
function getBulletinWeeks(exchange: AgriExchangeData) {
  if (!exchange.bulletinWeeks) {
    const weeks = new Set<string>()

    for (const points of Object.values(exchange.prices)) {
      for (const row of points) {
        if (isQuoted(row)) {
          weeks.add(isoMonday(row[0]))
        }
      }
    }

    exchange.bulletinWeeks = Array.from(weeks).sort()
  }

  return exchange.bulletinWeeks
}

function lastQuoted(points: AgriPoint[], count: number) {
  const quoted: AgriPoint[] = []

  for (let i = points.length - 1; i >= 0 && quoted.length < count; i--) {
    if (isQuoted(points[i])) {
      quoted.push(points[i])
    }
  }

  return quoted
}

export class AgriDataset {
  exchanges: { [borsa: string]: AgriExchangeData }
  private barsCache: { [market: string]: { [timeframe: number]: any[][] } } = {}

  constructor(exchanges: { [borsa: string]: AgriExchangeData }) {
    this.exchanges = exchanges
  }

  private resolve(market: string) {
    const match = typeof market === 'string' && market.match(/^([A-Z]+):(.+)$/)

    if (!match) {
      return null
    }

    const exchange = this.exchanges[match[1].toLowerCase()]
    const product = exchange && exchange.products[match[2]]

    return product ? { exchange, product } : null
  }

  private getExchange(borsa: string) {
    const exchange = this.exchanges[String(borsa).toLowerCase()]

    if (!exchange) {
      throw new Error('borsa sconosciuta o disattivata')
    }

    return exchange
  }

  /** what /products returned */
  markets(): string[] {
    return Object.values(this.exchanges).reduce(
      (acc, exchange) =>
        acc.concat(Object.values(exchange.products).map((p: any) => p.market)),
      []
    )
  }

  /** what /historical returned (from/to/timeframe in ms, bar time in s) */
  historical({
    from,
    to,
    timeframe,
    markets = []
  }: {
    from: number
    to: number
    timeframe: number
    markets: string[]
  }) {
    const results = []

    for (const market of markets) {
      const resolved = this.resolve(market)

      if (!resolved) {
        continue
      }

      const cache = this.barsCache[market] || (this.barsCache[market] = {})

      if (!cache[timeframe]) {
        cache[timeframe] = buildBars(
          market,
          resolved.exchange.prices[resolved.product.code] || [],
          timeframe
        )
      }

      for (const bar of cache[timeframe]) {
        const ms = bar[0] * 1000

        if (ms >= from && ms < to) {
          results.push(bar)
        }
      }
    }

    results.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))

    return {
      format: 'point',
      columns: BAR_COLUMNS.reduce((acc, name, index) => {
        acc[name] = index
        return acc
      }, {}),
      results
    }
  }

  catalog() {
    const products = []

    for (const exchange of Object.values(this.exchanges)) {
      for (const p of Object.values(exchange.products) as any[]) {
        products.push({
          market: p.market,
          borsa: p.borsa,
          code: p.code,
          name: p.name,
          group: p.group,
          category: p.category,
          category_path: p.category_path,
          unit: p.unit,
          first: p.first,
          last: p.last,
          n: p.n,
          n_quoted: p.n_quoted
        })
      }
    }

    return products
  }

  series(market: string, kind: 'prices' | 'averages' = 'prices') {
    const resolved = this.resolve(market)

    if (!resolved) {
      throw new Error('mercato sconosciuto')
    }

    const { exchange, product } = resolved

    return {
      market: product.market,
      name: product.name,
      unit: product.unit,
      kind,
      // [date, low, high], low/high null when not quoted (never 0)
      points: exchange[kind][product.code] || []
    }
  }

  /** last two quoted observations of each market (watchlist) */
  latest(markets: string[]) {
    const output = {}

    for (const market of markets) {
      const resolved = this.resolve(market)

      if (!resolved) {
        continue
      }

      const quoted = lastQuoted(
        resolved.exchange.prices[resolved.product.code] || [],
        2
      )

      output[resolved.product.market] = {
        last: quoted[0] || null,
        previous: quoted[1] || null
      }
    }

    return output
  }

  /**
   * raw rows of the last `weeks` weeks before the last quoted observation of
   * each market (market map)
   */
  recent(markets: string[], weeks = 53) {
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 104) {
      throw new Error('weeks expected (1..104)')
    }

    const output = {}

    for (const market of markets) {
      const resolved = this.resolve(market)

      if (!resolved) {
        continue
      }

      const points = resolved.exchange.prices[resolved.product.code] || []
      const last = lastQuoted(points, 1)[0]

      if (!last) {
        output[resolved.product.market] = []
        continue
      }

      const cutoff = new Date(dateToMs(last[0]) - weeks * 7 * DAY)
        .toISOString()
        .slice(0, 10)

      output[resolved.product.market] = points.filter(
        p => p[0] >= cutoff && p[0] <= last[0]
      )
    }

    return output
  }

  /** one bulletin (ISO week) of an exchange vs the previous one */
  bulletin(borsa: string, date?: string) {
    const exchange = this.getExchange(borsa)

    if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      throw new Error('data non valida (atteso AAAA-MM-GG)')
    }

    const weeks = getBulletinWeeks(exchange)
    const index =
      date === undefined ? weeks.length - 1 : weeks.indexOf(isoMonday(date))

    if (index === -1) {
      throw new Error('nessun bollettino in quella settimana')
    }

    const week = weeks[index]
    const previousWeek = index > 0 ? weeks[index - 1] : null
    const dates = new Set<string>()
    const previousDates = new Set<string>()
    const products = []

    for (const product of Object.values(exchange.products) as any[]) {
      const points = exchange.prices[product.code] || []
      let current = null
      let previous = null
      let lastBefore = null

      for (const row of points) {
        if (!isQuoted(row)) {
          continue
        }

        const monday = isoMonday(row[0])

        if (monday === week) {
          current = row
        } else if (monday === previousWeek) {
          previous = row
        } else if (monday < (previousWeek || week)) {
          lastBefore = row
        }
      }

      if (!current && !previous) {
        continue
      }

      if (current) {
        dates.add(current[0])
      }

      if (previous) {
        previousDates.add(previous[0])
      }

      products.push({
        market: product.market,
        current,
        previous,
        // last quotation before the previous bulletin, only for products
        // quoted now and not in the previous bulletin (back on the list)
        last_before: current && !previous ? lastBefore : null
      })
    }

    return {
      borsa: exchange.borsa,
      week,
      dates: Array.from(dates).sort(),
      previous_week: previousWeek,
      previous_dates: Array.from(previousDates).sort(),
      next_week: index < weeks.length - 1 ? weeks[index + 1] : null,
      products
    }
  }

  revisions(borsa: string, since?: string) {
    const exchange = this.getExchange(borsa)

    if (since && isNaN(Date.parse(since))) {
      throw new Error('since non valido (atteso ISO 8601)')
    }

    const sinceMs = since ? Date.parse(since) : null

    return sinceMs === null
      ? exchange.revisions
      : exchange.revisions.filter(r => Date.parse(r.detected_at) >= sinceMs)
  }

  meta() {
    const output = {}

    for (const [borsa, exchange] of Object.entries(this.exchanges)) {
      output[borsa] = {
        meta: exchange.meta,
        exchange: exchange.exchange,
        has_revisions: exchange.revisions.length > 0,
        has_averages: Object.keys(exchange.averages).length > 0
      }
    }

    return output
  }
}

// shortcut: every year of every exchange is downloaded at boot (~3 MB for
// Verona), load years on demand if the first load gets too slow
export async function loadAgriDataset(fetchText: FetchText, borse: string[]) {
  const loaded = await Promise.all(
    borse.map(borsa => loadExchange(fetchText, borsa))
  )

  return new AgriDataset(
    loaded.reduce((acc, exchange) => {
      acc[exchange.borsa] = exchange
      return acc
    }, {})
  )
}

/** meta.json of one exchange, to check for updates without reloading all */
export async function fetchAgriMeta(fetchText: FetchText, borsa: string) {
  const text = await fetchText(`${borsa}/meta.json`)

  return text === null ? null : JSON.parse(text)
}

/** FetchText over HTTP (raw.githubusercontent.com sends CORS *) */
export function httpFetchText(baseUrl: string): FetchText {
  const base = /\/$/.test(baseUrl) ? baseUrl : baseUrl + '/'

  return async path => {
    const response = await fetch(base + path)

    if (response.status === 404) {
      return null
    }

    if (!response.ok) {
      throw new Error(`${path}: HTTP ${response.status}`)
    }

    return response.text()
  }
}

/** exchanges to read: Bologna reuse conditions are not verified, off by default */
export function getAgriBorse() {
  return ['verona'].concat(
    import.meta.env.VITE_APP_ENABLE_BOLOGNA === 'true' ? ['bologna'] : []
  )
}

export const DEFAULT_AGRI_DATA_URL =
  'https://raw.githubusercontent.com/a1oysio/prezzi-agricoli/main/dataset/'

let current: AgriDataset | null = null

export function setAgriDataset(dataset: AgriDataset) {
  current = dataset
}

export function getAgriDataset() {
  if (!current) {
    throw new Error('dati agricoli non ancora caricati')
  }

  return current
}
