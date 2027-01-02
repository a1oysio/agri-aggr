import fs from 'fs'
import path from 'path'
import { beforeAll, describe, expect, test } from 'vitest'

import {
  AGRI_BORSE,
  AgriDataset,
  FetchText,
  TIMEFRAMES,
  borsaFolder,
  dateToMs,
  isoWeekStart,
  loadAgriDataset,
  parseCsv
} from '@/services/agriData'

const FIXTURES = path.join(__dirname, 'fixtures/dataset')
const REAL_DATASET = path.join(__dirname, '../../datini/dataset')

const sec = (date: string) => dateToMs(date) / 1000
const ALL = { from: 0, to: Date.UTC(2100, 0, 1) }

const fsFetchText =
  (root: string): FetchText =>
  async file => {
    const full = path.join(root, file)
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null
  }

const load = (borse = ['verona'], root = FIXTURES) =>
  loadAgriDataset(fsFetchText(root), borse)

function bars(
  dataset: AgriDataset,
  market: string,
  timeframe = TIMEFRAMES.WEEK
) {
  const out = dataset.historical({ ...ALL, timeframe, markets: [market] })
  const c = out.columns as { [name: string]: number }

  return out.results.map(r => ({
    time: r[c.time],
    market: r[c.market],
    open: r[c.open],
    high: r[c.high],
    low: r[c.low],
    close: r[c.close],
    vbuy: r[c.vbuy],
    date: r[c.date],
    n: r[c.n]
  }))
}

describe('helpers', () => {
  test('parseCsv handles quoted commas and escaped quotes', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n1,\n')).toEqual([
      { a: 'x, y', b: 'say "hi"' },
      { a: '1', b: '' }
    ])
  })

  test('isoWeekStart: monday stays, friday / thursday / sunday go to monday', () => {
    expect(isoWeekStart(dateToMs('2025-01-13'))).toBe(dateToMs('2025-01-13'))
    expect(isoWeekStart(dateToMs('2024-10-04'))).toBe(dateToMs('2024-09-30'))
    expect(isoWeekStart(dateToMs('2025-01-02'))).toBe(dateToMs('2024-12-30'))
    expect(isoWeekStart(dateToMs('2025-01-19'))).toBe(dateToMs('2025-01-13'))
  })
})

describe('bars (fixtures)', () => {
  let dataset: AgriDataset

  beforeAll(async () => {
    dataset = await load()
  })

  test('Bologna is not loaded unless asked', () => {
    expect(Object.keys(dataset.exchanges)).toEqual(['verona'])
    expect(bars(dataset, 'BOLOGNA:649')).toEqual([])
    expect(dataset.markets().some(m => m.startsWith('BOLOGNA:'))).toBe(false)
  })

  test('weekly bars: published low/high, midpoint open/close, zero volumes', () => {
    expect(
      bars(dataset, 'VERONA:4').find(b => b.time === sec('2025-01-13'))
    ).toEqual({
      time: sec('2025-01-13'),
      market: 'VERONA:4',
      open: 249.5,
      high: 250,
      low: 249,
      close: 249.5,
      vbuy: 0,
      date: '2025-01-13',
      n: 1
    })
  })

  test('empty low and high => no bar (no zero, no fill)', () => {
    const result = bars(dataset, 'VERONA:4')

    expect(result.length).toBe(4)
    expect(result.some(b => b.time === sec('2025-01-20'))).toBe(false)
    expect(result.some(b => b.low === 0 || b.high === 0)).toBe(false)
  })

  test('only one of low/high => that value for all four', () => {
    const b = bars(dataset, 'VERONA:4').find(b => b.time === sec('2025-01-27'))

    expect([b.open, b.high, b.low, b.close]).toEqual([255, 255, 255, 255])
  })

  test('friday observation is placed on its ISO monday, real date kept', () => {
    const result = bars(dataset, 'VERONA:9')

    expect(result.length).toBe(1)
    expect(result[0].time).toBe(sec('2024-09-30'))
    expect(result[0].date).toBe('2024-10-04')
  })

  test('Bologna when enabled: thursday -> monday, low > high kept', async () => {
    const result = bars(await load(['verona', 'bologna']), 'BOLOGNA:649')

    expect(result[0].time).toBe(sec('2024-12-30'))
    expect(result[0].low).toBe(232)
    expect(result[0].high).toBe(228)
    expect(result[0].date).toBe('2025-01-02')
  })

  test('monthly bars aggregate quoted observations only', () => {
    expect(
      bars(dataset, 'VERONA:4', TIMEFRAMES.MONTH).map(b => [
        b.time,
        b.open,
        b.high,
        b.low,
        b.close,
        b.n
      ])
    ).toEqual([
      [sec('2025-01-01'), 241, 255, 240, 255, 3],
      [sec('2025-02-01'), 262, 264, 260, 262, 1]
    ])
  })

  test('2 and 3 weeks bars start on a monday and aggregate consecutive weeks', () => {
    for (const timeframe of [TIMEFRAMES.WEEK2, TIMEFRAMES.WEEK3]) {
      const result = bars(dataset, 'VERONA:4', timeframe)

      for (const b of result) {
        expect(new Date(b.time * 1000).getUTCDay()).toBe(1)
        expect((b.time * 1000 - dateToMs('1970-01-05')) % timeframe).toBe(0)
      }

      expect(result.reduce((acc, b) => acc + b.n, 0)).toBe(4)
    }

    expect(
      bars(dataset, 'VERONA:4', TIMEFRAMES.WEEK2).map(b => [
        b.time,
        b.low,
        b.high,
        b.n
      ])
    ).toEqual([
      [sec('2025-01-06'), 240, 250, 2],
      [sec('2025-01-20'), 255, 255, 1],
      [sec('2025-02-03'), 260, 264, 1]
    ])
  })

  test('quarter and half-year bars align on calendar boundaries', () => {
    expect(
      bars(dataset, 'VERONA:4', TIMEFRAMES.QUARTER).map(b => [
        b.time,
        b.low,
        b.high,
        b.n
      ])
    ).toEqual([[sec('2025-01-01'), 240, 264, 4]])
    expect(
      bars(dataset, 'VERONA:9', TIMEFRAMES.SEMESTER).map(b => b.time)
    ).toEqual([sec('2024-07-01')])
  })

  test('from/to filter (ms, to exclusive) and unknown markets ignored', () => {
    const out = dataset.historical({
      from: dateToMs('2025-01-13'),
      to: dateToMs('2025-01-27'),
      timeframe: TIMEFRAMES.WEEK,
      markets: ['VERONA:4', 'VERONA:999', 'NOPE']
    })

    expect(out.results.map(r => r[0])).toEqual([sec('2025-01-13')])
  })

  test('unsupported timeframe is rejected', () => {
    expect(() =>
      dataset.historical({ ...ALL, timeframe: 60000, markets: ['VERONA:4'] })
    ).toThrow(/unsupported timeframe/)
  })

  test('a missing prices year is an error, not a silent hole', async () => {
    const fetchText = fsFetchText(FIXTURES)
    const without2024: FetchText = file =>
      file === 'verona/prices/2024.csv'
        ? Promise.resolve(null)
        : fetchText(file)

    await expect(loadAgriDataset(without2024, ['verona'])).rejects.toThrow(
      /prices\/2024\.csv/
    )
  })
})

describe('partial loading', () => {
  const failing: FetchText = async file => {
    throw new Error(`${file}: HTTP 500`)
  }
  const fixtures = fsFetchText(FIXTURES)

  test('a broken exchange does not take the others down', async () => {
    const dataset = await loadAgriDataset(
      file => (file.startsWith('foggia/') ? failing(file) : fixtures(file)),
      ['verona', 'foggia']
    )

    expect(Object.keys(dataset.exchanges)).toEqual(['verona'])
    expect(dataset.errors.foggia).toMatch('HTTP 500')
  })

  test('a failed reload keeps the previous data', async () => {
    const previous = await load()
    const dataset = await loadAgriDataset(failing, ['verona'], () => previous)

    expect(dataset.exchanges.verona).toBe(previous.exchanges.verona)
    expect(dataset.errors.verona).toMatch('HTTP 500')
  })

  test('two loads at once do not erase each other', async () => {
    let current = await load(['verona'])
    let release: () => void
    const wait = new Promise<void>(resolve => (release = resolve))
    const slow = loadAgriDataset(
      file => wait.then(() => fixtures(file)),
      ['bologna'],
      () => current
    )

    // ends while bologna is still downloading
    current = new AgriDataset({ ...current.exchanges, foggia: null }, {})
    release()

    expect(Object.keys((await slow).exchanges).sort()).toEqual([
      'bologna',
      'foggia',
      'verona'
    ])
  })

  test('nothing loaded at all is an error', async () => {
    await expect(loadAgriDataset(failing, ['verona'])).rejects.toThrow(
      'HTTP 500'
    )
  })
})

describe('/agri/* equivalents (fixtures)', () => {
  let dataset: AgriDataset

  beforeAll(async () => {
    dataset = await load()
  })

  test('catalog', () => {
    const catalog = dataset.catalog()
    const p = catalog.find(p => p.market === 'VERONA:4')

    expect(catalog.length).toBe(2)
    expect(p).toMatchObject({
      code: '4',
      name: 'Grano Fino (p.s. 78/79, imp. 1%)',
      group: 'CEREALI (prezzo base per Tonnellata)',
      category: 'GRANO TENERO',
      unit: 'EUR/t',
      first: '2025-01-06',
      last: '2025-02-03',
      n: 5,
      borsa: 'verona'
    })
  })

  test('series keeps unquoted weeks as null, never 0', () => {
    const series = dataset.series('VERONA:4')

    expect(series.unit).toBe('EUR/t')
    expect(series.points[2]).toEqual(['2025-01-20', null, null])
    expect(series.points[3]).toEqual(['2025-01-27', null, 255])
    expect(() => dataset.series('BOLOGNA:649')).toThrow()
  })

  test('latest: last two quoted observations, unquoted weeks skipped', () => {
    expect(
      dataset.latest(['VERONA:4', 'VERONA:9', 'BOLOGNA:649', 'NOPE'])
    ).toEqual({
      'VERONA:4': {
        last: ['2025-02-03', 260, 264],
        previous: ['2025-01-27', null, 255]
      },
      'VERONA:9': { last: ['2024-10-04', 1.5, 1.7], previous: null }
    })
  })

  test('recent: rows of the last N weeks before the last quotation', () => {
    const recent = dataset.recent(
      ['VERONA:4', 'VERONA:9', 'BOLOGNA:649', 'NOPE'],
      2
    )

    expect(recent['VERONA:4']).toEqual([
      ['2025-01-20', null, null],
      ['2025-01-27', null, 255],
      ['2025-02-03', 260, 264]
    ])
    expect(Object.keys(recent)).toEqual(['VERONA:4', 'VERONA:9'])
    expect(dataset.recent(['VERONA:4'])['VERONA:4'].length).toBe(5)
    expect(() => dataset.recent(['VERONA:4'], 0)).toThrow()
  })

  test('bulletin: latest ISO week vs the previous one', () => {
    const bulletin = dataset.bulletin('verona')

    expect(bulletin.week).toBe('2025-02-03')
    expect(bulletin.previous_week).toBe('2025-01-27')
    expect(bulletin.next_week).toBe(null)
    expect(bulletin.dates).toEqual(['2025-02-03'])
    expect(bulletin.products).toEqual([
      {
        market: 'VERONA:4',
        current: ['2025-02-03', 260, 264],
        previous: ['2025-01-27', null, 255],
        last_before: null
      }
    ])
  })

  test('bulletin: unquoted week skipped, back on the list', () => {
    const b = dataset.bulletin('verona', '2025-01-29')
    expect([b.week, b.previous_week, b.next_week]).toEqual([
      '2025-01-27',
      '2025-01-13',
      '2025-02-03'
    ])

    const october = dataset.bulletin('verona', '2024-10-04')
    expect(october.week).toBe('2024-09-30')
    expect(october.previous_week).toBe(null)
    expect(october.products[0].current).toEqual(['2024-10-04', 1.5, 1.7])

    const january = dataset.bulletin('verona', '2025-01-06')
    expect(january.previous_week).toBe('2024-09-30')
    expect(january.products.map(p => p.market).sort()).toEqual([
      'VERONA:4',
      'VERONA:9'
    ])

    expect(() => dataset.bulletin('verona', '2025-01-20')).toThrow()
    expect(() => dataset.bulletin('verona', 'ieri')).toThrow()
    expect(() => dataset.bulletin('bologna')).toThrow()
  })

  test('revisions with since', () => {
    expect(dataset.revisions('verona').length).toBe(2)
    expect(dataset.revisions('verona', '2025-02-01')).toEqual([
      {
        detected_at: '2025-02-10T06:00:00+00:00',
        issue: 1303,
        date: '2025-01-27',
        code: '4',
        market: 'VERONA:4',
        low_old: 3,
        high_old: 3,
        low_new: null,
        high_new: null
      }
    ])
    expect(() => dataset.revisions('verona', 'yesterday')).toThrow()
    expect(() => dataset.revisions('bologna')).toThrow()
  })

  test('meta', () => {
    const meta = dataset.meta()

    expect(Object.keys(meta)).toEqual(['verona'])
    expect(meta['verona'].meta.last_issue_number).toBe(1303)
    expect(meta['verona'].exchange.license).toBe('CC BY 4.0')
  })
})

describe.skipIf(!fs.existsSync(REAL_DATASET))('real datini dataset', () => {
  let dataset: AgriDataset

  beforeAll(async () => {
    dataset = await load(['verona', 'bologna'], REAL_DATASET)
  })

  test('VERONA:4 Grano Fino on 2025-01-13 => low 249, high 250', () => {
    const out = dataset.historical({
      from: dateToMs('2025-01-13'),
      to: dateToMs('2025-01-20'),
      timeframe: TIMEFRAMES.WEEK,
      markets: ['VERONA:4']
    })
    const c = out.columns as { [name: string]: number }

    expect(out.results.length).toBe(1)
    expect(out.results[0][c.low]).toBe(249)
    expect(out.results[0][c.high]).toBe(250)
    expect(out.results[0][c.time]).toBe(sec('2025-01-13'))
  })

  for (const borsa of ['verona', 'bologna']) {
    test(`${borsa}: products and quoted rows match the CSV`, () => {
      const dir = path.join(REAL_DATASET, borsa)
      const products = parseCsv(
        fs.readFileSync(path.join(dir, 'products.csv'), 'utf8')
      )
      const prefix = borsa.toUpperCase() + ':'

      expect(dataset.markets().filter(m => m.startsWith(prefix)).length).toBe(
        products.length
      )

      // every year file listed in meta.json was read
      let rows = 0
      let quoted = 0
      for (const file of fs.readdirSync(path.join(dir, 'prices'))) {
        for (const r of parseCsv(
          fs.readFileSync(path.join(dir, 'prices', file), 'utf8')
        )) {
          rows++
          if (r.low !== '' || r.high !== '') quoted++
        }
      }

      const exchange = dataset.exchanges[borsa]
      const points = Object.values(exchange.prices).flat()
      expect(points.length).toBe(rows)

      const barsCount = Object.keys(exchange.products).reduce(
        (acc, code) =>
          acc +
          dataset.historical({
            ...ALL,
            timeframe: TIMEFRAMES.WEEK,
            markets: [prefix + code]
          }).results.length,
        0
      )
      expect(barsCount).toBe(quoted)
    })
  }
})

describe.skipIf(!fs.existsSync(REAL_DATASET))(
  'real datini dataset: torino',
  () => {
    test('all products and quoted rows, values as in the CSV', async () => {
      const dataset = await load(['torino'], REAL_DATASET)
      const csv = (file: string) =>
        parseCsv(
          fs.readFileSync(path.join(REAL_DATASET, 'torino', file), 'utf8')
        )
      const meta = JSON.parse(
        fs.readFileSync(path.join(REAL_DATASET, 'torino/meta.json'), 'utf8')
      )
      const markets = dataset.markets()
      expect(markets.length).toBe(csv('products.csv').length)
      expect(
        markets.reduce(
          (sum, m) =>
            sum +
            dataset.series(m).points.filter(p => p[1] !== null || p[2] !== null)
              .length,
          0
        )
      ).toBe(meta.n_quoted)

      // low > high is kept as published
      const rows = csv('prices/2015.csv')
      const inverted = rows.find(r => r.low && r.high && +r.low > +r.high)
      expect(
        dataset
          .series(`TORINO:${inverted.code}`)
          .points.find(p => p[0] === inverted.date)
      ).toEqual([inverted.date, +inverted.low, +inverted.high])
    })
  }
)

describe.skipIf(!fs.existsSync(REAL_DATASET))(
  'real datini dataset: foggia and verona-energia',
  () => {
    let dataset: AgriDataset

    beforeAll(async () => {
      dataset = await load(
        ['foggia', 'foggia_olivicoli', 'verona_energia'],
        REAL_DATASET
      )
    })

    test('foggia folders load under FOGGIA / FOGGIA_OLIVICOLI', () => {
      for (const [borsa, prefix] of [
        ['foggia', 'FOGGIA:'],
        ['foggia-olivicoli', 'FOGGIA_OLIVICOLI:']
      ]) {
        const products = parseCsv(
          fs.readFileSync(
            path.join(REAL_DATASET, borsa, 'products.csv'),
            'utf8'
          )
        )
        expect(dataset.markets().filter(m => m.startsWith(prefix)).length).toBe(
          products.length
        )
      }
    })

    test('energy: one series per value, low = high = the CSV value', () => {
      const row = parseCsv(
        fs.readFileSync(
          path.join(REAL_DATASET, 'verona-energia/prices/2026.csv'),
          'utf8'
        )
      ).find(r => r.date === '2026-01-15' && r.code === '583')
      const point = (id: string) =>
        dataset
          .series(`VERONA_ENERGIA:583-${id}`)
          .points.find(p => p[0] === '2026-01-15')

      expect(point('netto')).toEqual(['2026-01-15', +row.price, +row.price])
      expect(point('accisa')).toEqual([
        '2026-01-15',
        +row.price_with_excise,
        +row.price_with_excise
      ])
      expect(point('consumo')).toEqual([
        '2026-01-15',
        +row.consumer_price,
        +row.consumer_price
      ])
      expect(dataset.series('VERONA_ENERGIA:583-netto').name).toContain(
        'prezzo netto'
      )
      expect(() => dataset.series('VERONA_ENERGIA:583')).toThrow()
    })

    test('energy revisions: only the changed values', () => {
      const revisions = dataset
        .revisions('verona_energia')
        .filter(r => r.issue === 1459 && r.date === '2026-10-15')
      expect(revisions.some(r => r.code === '590-consumo')).toBe(true)
      expect(revisions.some(r => r.code === '590-netto')).toBe(false)
    })
  }
)

describe.skipIf(!fs.existsSync(REAL_DATASET))(
  'real datini dataset: every borsa',
  () => {
    // the energy products are split in 3 series, tested above
    for (const borsa of AGRI_BORSE.filter(id => id !== 'verona_energia')) {
      test(`${borsa}: products and quoted rows match the source`, async () => {
        const dataset = await load([borsa], REAL_DATASET)
        const dir = path.join(REAL_DATASET, borsaFolder(borsa))
        const meta = JSON.parse(
          fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')
        )
        const markets = dataset.markets()

        expect(markets.length).toBe(
          parseCsv(fs.readFileSync(path.join(dir, 'products.csv'), 'utf8'))
            .length
        )
        // series() resolves every market id
        expect(
          markets
            .flatMap(market => dataset.series(market).points)
            .filter(p => p[1] !== null || p[2] !== null).length
        ).toBe(meta.n_quoted)
      }, 30000)
    }
  }
)
