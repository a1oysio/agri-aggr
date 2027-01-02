import { describe, expect, test, vi } from 'vitest'
import defaultIndicators from '../src/store/defaultIndicators.json'

// buildUtils imports the whole app store and browser globals: stub them
vi.mock('@/store', () => ({ default: { state: {}, getters: {} } }))
vi.stubGlobal('window', {
  location: { search: '', href: '' },
  navigator: { userAgent: '' }
})
;(window as any).top = window
vi.stubGlobal('navigator', { userAgent: '' })
vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
vi.stubGlobal('document', {
  createElement: () => ({ getContext: () => null, style: {} }),
  addEventListener() {}
})

const { build, getBuildedIndicator, getRendererIndicatorData } = await import(
  '../src/components/chart/buildUtils'
)
const { advanceIndicatorState } = await import(
  '../src/components/chart/indicatorState'
)
const { default: seriesUtils } = await import(
  '../src/components/chart/serieUtils'
)

const WEEK = 604800
// monday 2024-01-08 00:00 UTC (ISO week 2 of 2024)
const T0 = Date.UTC(2024, 0, 8) / 1000

/**
 * Run a default indicator over weekly bars the way chart.ts does: the adapter
 * runs on quoted weeks only, and a closed bar advances the indicator state
 * (isGap = true for weeks without quotation).
 * `weeks[i]` = [low, high] or null (not quoted); returns the plotted values
 * of the first plot for each week (undefined where nothing is drawn).
 */
function run(id: string, weeks: ([number, number] | null)[], opts = {}) {
  const indicator: any = {
    id,
    script: (defaultIndicators as any)[id].script,
    options: {}
  }

  indicator.model = build(indicator, {})

  for (const key in indicator.model.options) {
    indicator.options[key] = indicator.model.options[key].default
  }

  Object.assign(indicator.options, opts)

  const data = getRendererIndicatorData(indicator)
  const adapter = getBuildedIndicator(indicator.model, {}, indicator.options)
  const apis = indicator.model.plots.map(plot => ({ id: plot.id }))
  const out = []
  let length = 0

  weeks.forEach((week, i) => {
    length++

    if (!week) {
      advanceIndicatorState(data, true)
      out.push(undefined)
      return
    }

    const [low, high] = week
    const mid = (low + high) / 2
    const renderer: any = {
      length,
      localTimestamp: T0 + i * WEEK,
      timestamp: T0 + i * WEEK,
      timeframe: WEEK,
      series: {},
      bar: {},
      sources: { 'VERONA:4': { active: true, open: mid, high, low, close: mid } }
    }

    adapter(
      renderer,
      data.functions,
      data.variables,
      apis,
      indicator.options,
      seriesUtils
    )

    out.push(apis.map(api => renderer.series[api.id]))
    advanceIndicatorState(data, false)
  })

  return out
}

const flat = (v: number): [number, number] => [v, v]

describe('indicatori solo prezzo', () => {
  test('media mobile: la finestra conta le rilevazioni, non le settimane', () => {
    // 10, 20, 30, (non quotata), 40 con finestra 3 => (20+30+40)/3 = 30
    const out = run('movingaverages', [flat(10), flat(20), flat(30), null, flat(40)], {
      fastlen: 3
    })

    expect(out[2][0].value).toBeCloseTo(20) // (10+20+30)/3
    expect(out[3]).toBeUndefined()
    expect(out[4][0].value).toBeCloseTo(30)
  })

  test('media mobile: ogni linea parte quando la sua finestra è piena', () => {
    const out = run('movingaverages', [100, 200, 300, 400].map(flat), {
      fastlen: 2,
      midlen: 4,
      slowlen: 52
    })

    expect(out.map(points => points[0].value)).toEqual([NaN, 150, 250, 350])
    expect(out.map(points => points[1].value)).toEqual([NaN, NaN, NaN, 250])
    expect(out.every(points => isNaN(points[2].value))).toBe(true)
  })

  test('Bollinger e Donchian: nessuna banda con la finestra incompleta', () => {
    for (const [id, opts] of [
      ['bollinger', { blen: 3 }],
      ['donchian', { dlen: 3 }]
    ] as const) {
      const out = run(id, [flat(10), flat(20), flat(30)], opts)

      expect(out[1][0].lowerValue).toBeNaN()
      expect(out[1][0].higherValue).toBeNaN()
      expect(out[2][0].lowerValue).not.toBeNaN()
    }
  })

  test('Bollinger: serie costante => bande uguali alla media', () => {
    const out = run('bollinger', [flat(50), flat(50), flat(50), flat(50)], {
      blen: 3
    })

    expect(out[3][0].lowerValue).toBeCloseTo(50)
    expect(out[3][0].higherValue).toBeCloseTo(50)
  })

  test('Bollinger: deviazione standard di popolazione', () => {
    // 10, 20, 30 => media 20, sigma = sqrt(200/3)
    const out = run('bollinger', [flat(10), flat(20), flat(30)], {
      blen: 3,
      bmult: 1
    })
    const sigma = Math.sqrt(200 / 3)

    expect(out[2][0].lowerValue).toBeCloseTo(20 - sigma)
    expect(out[2][0].higherValue).toBeCloseTo(20 + sigma)
  })

  test('Donchian: massimo e minimo delle ultime N rilevazioni, buchi saltati', () => {
    // max/min su 3 rilevazioni: 5-9, 4-7, (buco), 6-8 => ultime 3 = [9..],[7],[8]
    const out = run('donchian', [[2, 5], [3, 9], [1, 4], null, [6, 8]], {
      dlen: 3
    })

    expect(out[2][0]).toMatchObject({ lowerValue: 1, higherValue: 9 })
    // ultime 3 quotate: (3,9) (1,4) (6,8) => min 1, max 9
    expect(out[4][0]).toMatchObject({ lowerValue: 1, higherValue: 9 })
  })

  test('anno su anno: stessa settimana ISO, vuoto se non quotata', () => {
    const weeks: ([number, number] | null)[] = new Array(53).fill(null)
    weeks[0] = flat(100) // 2024-01-08, settimana ISO 2
    weeks[1] = flat(100) // settimana 3
    weeks[52] = flat(110) // 2025-01-06, settimana ISO 2
    weeks.push(flat(120)) // 2025-01-13, settimana ISO 3

    const out = run('yoy', weeks)

    expect(out[0][0].value).toBeNull()
    expect(out[52][0].value).toBeCloseTo(10)
    expect(out[53][0].value).toBeCloseTo(20)
  })

  test('anno su anno: nessuna settimana vicina se manca quella esatta', () => {
    const weeks: ([number, number] | null)[] = new Array(54).fill(null)
    weeks[0] = flat(100) // settimana 2 del 2024
    weeks[53] = flat(110) // 2025-01-13 = settimana 3: nel 2024 non quotata

    expect(run('yoy', weeks)[53][0].value).toBeNull()
  })

  test('listino invariato: conta le rilevazioni uguali consecutive', () => {
    const out = run('unchanged', [
      [10, 12],
      [10, 12],
      [10, 12],
      null,
      [10, 12],
      [10, 13]
    ])

    expect(out.map(o => o && o[0].value)).toEqual([0, 1, 2, undefined, 3, 0])
  })
})

describe('opzioni TPO', () => {
  const OLD_PROFILE =
    'plotcandlestick(avg_ohlc_with_gaps(bar))\n\n// profile (overlay, see tpoOverlay.ts): options.useLeftAxis options.tpoColored options.tpoLetters options.tickSize options.profileWidth'

  test.each(['price', 'marketprofile'])('%s: etichette chiare', id => {
    const script = (defaultIndicators as any)[id].script
    const { options } = build({ id, script, options: {} } as any, {})

    expect(options.tpoColored).toMatchObject({
      type: 'checkbox',
      label: 'Scala di colori'
    })
    expect(options.tpoLetters).toMatchObject({
      type: 'checkbox',
      label: 'Lettere'
    })
  })

  test('lo script salvato si aggiorna, quello modificato a mano no', async () => {
    const { upgradeDefaultScript } = await import(
      '../src/services/workspacesService'
    )
    const saved = { script: OLD_PROFILE, options: { tpoColored: false } }
    const edited = { script: OLD_PROFILE + '\nline(1)' }

    expect(upgradeDefaultScript('marketprofile', saved)).toBe(true)
    expect(saved.script).toBe(defaultIndicators.marketprofile.script)
    expect(saved.options.tpoColored).toBe(false)
    expect(upgradeDefaultScript('marketprofile', edited)).toBe(false)
  })
})
