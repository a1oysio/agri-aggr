import store from '@/store'
import { autoTick, computeTpo, tpoLetter, TpoProfile } from '@/utils/tpoProfile'
import type Chart from './chart'

/**
 * Canvas drawn above the chart pane (the lightweight-charts fork has no
 * custom series / primitives API).
 *
 * Two modes, both fed with the bars already computed by the indicator:
 * - candles: indicator with option `useTPO` (price): each bar is a column of
 *   blocks between its low and high, the plotted candles are made transparent;
 * - profile: indicator `marketprofile`: one profile of the bars on screen,
 *   anchored to the left or right edge of the pane.
 *
 * Coordinates are recomputed in a rAF loop only while a mode is active: the
 * library does not tell when the price scale moves, so the loop compares a
 * signature and redraws when it changes.
 */

const TRANSPARENT = 'rgba(0,0,0,0)'
const CANDLE_COLOR_KEYS = [
  'upColor',
  'downColor',
  'borderUpColor',
  'borderDownColor',
  'wickUpColor',
  'wickDownColor'
]
const FLAT_COLOR = 'rgba(120,150,200,0.45)'

type Mode = 'candles' | 'profile'

interface Target {
  indicator: any
  api: any
  mode: Mode
  bars: any[]
}

/** blue -> yellow -> red, t in 0..1 */
export function tpoHeatColor(t: number) {
  t = Math.min(1, Math.max(0, t))
  const hue = 220 - 220 * t
  return `hsla(${hue}, 70%, 50%, 0.6)`
}

export default class TpoOverlay {
  private canvas: HTMLCanvasElement
  private data: { [serieId: string]: any[] } = {}
  private version = 0
  private raf: number
  private lastSignature: string
  private hidden = new WeakSet<any>()

  constructor(private chart: Chart) {
    const element = chart.chartElement

    if (getComputedStyle(element).position === 'static') {
      element.style.position = 'relative'
    }

    this.canvas = document.createElement('canvas')
    this.canvas.style.cssText =
      'position:absolute;left:0;top:0;pointer-events:none;z-index:3'
    element.appendChild(this.canvas)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.raf = null
    this.canvas.remove()
  }

  /** bars computed by the indicators, by serie id (Chart.replaceData) */
  setData(seriesData: { [serieId: string]: any[] }) {
    for (const id in seriesData) {
      this.data[id] = seriesData[id]
    }

    this.version++
    this.sync()
  }

  /** call after indicators / options change */
  sync() {
    const targets = this.getTargets()

    for (const indicator of this.chart.loadedIndicators) {
      const api = indicator.apis[0]
      if (!api) {
        continue
      }
      const target = targets.find(t => t.api === api)
      // candles are replaced by the overlay: hide them (and give them back)
      if (target) {
        this.hidden.add(api)
        api.applyOptions(
          Object.assign(
            {},
            ...CANDLE_COLOR_KEYS.map(k => ({ [k]: TRANSPARENT }))
          )
        )
      } else if (!target && this.hidden.has(api)) {
        this.hidden.delete(api)
        api.applyOptions(
          Object.assign(
            {},
            ...CANDLE_COLOR_KEYS.filter(k => indicator.options[k]).map(k => ({
              [k]: indicator.options[k]
            }))
          )
        )
      }
    }

    this.lastSignature = null

    if (targets.length) {
      if (!this.raf) {
        this.loop()
      }
    } else {
      cancelAnimationFrame(this.raf)
      this.raf = null
      this.clear()
    }
  }

  private getTargets(): Target[] {
    const targets: Target[] = []

    for (const indicator of this.chart.loadedIndicators) {
      const api = indicator.apis[0]
      const bars = api && this.data[api.id]

      if (!bars || indicator.options.visible === false) {
        continue
      }

      if (indicator.libraryId === 'marketprofile') {
        targets.push({ indicator, api, mode: 'profile', bars })
      } else if (indicator.options.useTPO) {
        targets.push({ indicator, api, mode: 'candles', bars })
      }
    }

    return targets
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)

    const chart = this.chart.chartInstance

    if (!chart) {
      return
    }

    const targets = this.getTargets()
    const timeScale = chart.timeScale()
    const width = timeScale.width()
    const height = timeScale.height()
    const left = chart.priceScale('left').width()
    const probe = targets.map(t => {
      const last = t.bars[t.bars.length - 1]
      const ref = last && (last.high || last.close || 0)
      return `${t.api.priceToCoordinate(ref)}|${t.api.priceToCoordinate(ref + 1)}`
    })
    const signature = [
      this.version,
      width,
      height,
      left,
      timeScale.scrollPosition(),
      timeScale.options().barSpacing,
      probe.join(),
      JSON.stringify(targets.map(t => t.indicator.options))
    ].join('#')

    if (signature === this.lastSignature) {
      return
    }

    this.lastSignature = signature
    this.draw(targets, {
      left,
      width,
      height: this.chart.chartElement.clientHeight - height
    })
  }

  private clear() {
    const ctx = this.canvas.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  private draw(
    targets: Target[],
    pane: { left: number; width: number; height: number }
  ) {
    const dpr = window.devicePixelRatio || 1
    const element = this.chart.chartElement
    const w = element.clientWidth
    const h = element.clientHeight

    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr
      this.canvas.height = h * dpr
      this.canvas.style.width = w + 'px'
      this.canvas.style.height = h + 'px'
    }

    const ctx = this.canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.beginPath()
    ctx.rect(pane.left, 0, pane.width, pane.height)
    ctx.clip()

    const timeScale = this.chart.chartInstance.timeScale()
    const range = timeScale.getVisibleRange()

    for (const target of targets) {
      const bars = target.bars.filter(
        b =>
          typeof b.high === 'number' &&
          typeof b.low === 'number' &&
          (!range || (b.time >= range.from && b.time <= range.to))
      )

      if (!bars.length) {
        continue
      }

      const options = target.indicator.options
      const tick =
        Number(options.tickSize) > 0 ? Number(options.tickSize) : autoTick(bars)
      const profile = computeTpo(bars, tick)

      if (!profile) {
        continue
      }

      // stable letter: position in the whole serie, not in the visible part
      const positions = new Map(target.bars.map((b, i) => [b, i]))
      const letters = bars.map(b => tpoLetter(positions.get(b)))

      if (target.mode === 'profile') {
        this.drawProfile(ctx, target, profile, letters, pane)
      } else {
        this.drawCandles(ctx, target, bars, profile, letters)
      }

      this.drawNote(ctx, target, profile, pane)
    }

    ctx.restore()
  }

  private rowHeight(api, price: number, tick: number) {
    const y1 = api.priceToCoordinate(price - tick / 2)
    const y2 = api.priceToCoordinate(price + tick / 2)

    return y1 === null || y2 === null ? null : { y: y2, h: Math.abs(y1 - y2) }
  }

  private fillBlock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    letter?: string
  ) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, Math.max(1, w - 1), Math.max(1, h - 1))

    if (letter && w >= 7 && h >= 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.font = `${Math.floor(Math.min(h - 2, w - 1, 14))}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(letter, x + w / 2, y + h / 2)
    }
  }

  private drawCandles(
    ctx,
    target: Target,
    bars: any[],
    profile: TpoProfile,
    letters: string[]
  ) {
    const options = target.indicator.options
    const timeScale = this.chart.chartInstance.timeScale()
    const barWidth = Math.max(1, timeScale.options().barSpacing * 0.9)
    const half = profile.tick / 2

    for (const level of profile.levels) {
      const color = options.tpoColored
        ? tpoHeatColor(level.periods.length / profile.maxCount)
        : FLAT_COLOR

      for (const period of level.periods) {
        const bar = bars[period]
        const x = timeScale.timeToCoordinate(bar.time)

        // cell clipped to the real low / high of the bar (the grid slot can
        // reach up to half a tick beyond them)
        const top = Math.min(level.price + half, Math.max(bar.low, bar.high))
        const bottom = Math.max(level.price - half, Math.min(bar.low, bar.high))

        if (top <= bottom && bar.low !== bar.high) {
          continue
        }

        const y1 = target.api.priceToCoordinate(top)
        const y2 = target.api.priceToCoordinate(bottom)

        if (x === null || y1 === null || y2 === null) {
          continue
        }

        this.fillBlock(
          ctx,
          x - barWidth / 2,
          y1,
          barWidth,
          Math.abs(y2 - y1),
          color,
          options.tpoLetters ? letters[period] : undefined
        )
      }
    }
  }

  private drawProfile(
    ctx,
    target: Target,
    profile: TpoProfile,
    letters: string[],
    pane
  ) {
    const options = target.indicator.options
    const fromLeft = Boolean(options.useLeftAxis)
    const maxWidth = (pane.width * (Number(options.profileWidth) || 30)) / 100

    for (const level of profile.levels) {
      const row = this.rowHeight(target.api, level.price, profile.tick)

      if (!row) {
        continue
      }

      const count = level.periods.length
      const rowWidth = (maxWidth * count) / profile.maxCount
      const cell = rowWidth / Math.max(1, count)
      const inValueArea =
        level.price >= profile.vaLow && level.price <= profile.vaHigh
      const color = options.tpoColored
        ? tpoHeatColor(count / profile.maxCount)
        : inValueArea
          ? 'rgba(120,150,200,0.55)'
          : 'rgba(120,150,200,0.3)'

      level.periods.forEach((period, i) => {
        const x = fromLeft
          ? pane.left + i * cell
          : pane.left + pane.width - (i + 1) * cell

        this.fillBlock(
          ctx,
          x,
          row.y,
          cell,
          row.h,
          color,
          options.tpoLetters ? letters[period] : undefined
        )
      })

      if (level.price === profile.poc) {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        ctx.lineWidth = 1
        const x = fromLeft ? pane.left : pane.left + pane.width - rowWidth
        ctx.strokeRect(x, row.y, rowWidth, Math.max(1, row.h - 1))
      }
    }
  }

  /** what the numbers are (CLAUDE.md 2.2: derived values are declared in the UI) */
  private drawNote(ctx, target: Target, profile: TpoProfile, pane) {
    const market = store.state.panes.panes[this.chart.paneId].markets[0]
    const unit =
      store.state.agri &&
      store.state.agri.products[market] &&
      store.state.agri.products[market].unit
    const text =
      `TPO: una lettera per rilevazione, livelli di ${profile.tick}${unit ? ' ' + unit : ''}` +
      ` · ${profile.periods} rilevazioni` +
      (target.mode === 'profile'
        ? ` · VA ${profile.vaLow}–${profile.vaHigh} · POC ${profile.poc} (livello con più rilevazioni sovrapposte, non tempo scambiato)`
        : '')

    ctx.font = '10px sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.fillStyle = 'rgba(200,200,200,0.7)'
    ctx.fillText(text, pane.left + 6, pane.height - 4)
  }
}
