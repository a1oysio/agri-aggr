import store from '@/store'
import { ChartPaneState } from '@/store/panesSettings/chart'
import { PriceProfile, computePriceProfile } from '@/utils/agriAnalysis'
import { getTimeframeForHuman } from '@/utils/helpers'
import type Chart from './chart'

/**
 * Price profile drawn over the chart, on the right edge of the plot area.
 *
 * It uses the bars currently loaded in the chart at the selected grouping
 * (7G ... 1A) and only those inside the visible time range: each bar counts
 * once in every price bin touched by its [low, high]. There are no volumes in
 * the source data, so this is a count of bars (time at price), not a volume
 * profile. Unquoted periods produce no bar and are never counted.
 *
 * lightweight-charts (Tucsky fork, 4.1) has no drawing primitives and no price
 * scale change event: a requestAnimationFrame loop compares the visible range
 * and two price coordinates and redraws only when something changed.
 */

const numberFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
})

export default class MarketProfile {
  private chart: Chart
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private frame: number
  private profileKey: string
  private drawKey: string
  private profile: PriceProfile | null
  private message: string | null
  private barsCount = 0

  constructor(chart: Chart) {
    this.chart = chart

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'chart-market-profile'
    Object.assign(this.canvas.style, {
      position: 'absolute',
      top: '0',
      left: '0',
      pointerEvents: 'none',
      zIndex: '2'
    })
    this.ctx = this.canvas.getContext('2d')
    this.chart.chartElement.appendChild(this.canvas)

    this.loop = this.loop.bind(this)
    this.frame = requestAnimationFrame(this.loop)
  }

  get settings() {
    return (store.state[this.chart.paneId] as ChartPaneState).marketProfile
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.canvas.remove()
    this.canvas = null
  }

  /**
   * Force recompute (settings or data changed)
   */
  invalidate() {
    this.profileKey = null
    this.drawKey = null
  }

  private loop() {
    this.frame = requestAnimationFrame(this.loop)

    try {
      this.update()
    } catch (error) {
      // never break the chart because of the overlay
      console.error('[chart/market-profile]', error)
    }
  }

  private getMarket(): string | null {
    const visible = Object.keys(this.chart.marketsFilters).filter(
      market => this.chart.marketsFilters[market]
    )

    return visible.length === 1 ? visible[0] : null
  }

  private update() {
    const chartApi = this.chart.chartInstance

    if (!chartApi || !this.canvas) {
      return
    }

    const timeScale = chartApi.timeScale()
    const range = this.chart.getVisibleRange()
    const market = this.getMarket()
    const settings = this.settings

    const profileKey = [
      market,
      range ? range.from : null,
      range ? range.to : null,
      this.chart.timeframe,
      this.chart.chartCache.chunks.length,
      this.chart.chartCache.cacheRange.from,
      this.chart.chartCache.cacheRange.to,
      settings.binSize,
      settings.valueArea
    ].join('|')

    if (profileKey !== this.profileKey) {
      this.profileKey = profileKey
      this.drawKey = null
      this.computeProfile(market, range)
    }

    const api = this.chart.getPriceApi()
    const left = chartApi.priceScale('left').width()
    const width = timeScale.width()
    const height = this.chart.chartElement.clientHeight - timeScale.height()

    let referenceCoordinates = ''

    if (api && this.profile) {
      const bins = this.profile.bins
      referenceCoordinates =
        api.priceToCoordinate(bins[0].from) +
        ',' +
        api.priceToCoordinate(bins[bins.length - 1].to)
    }

    const drawKey = [
      left,
      width,
      height,
      window.devicePixelRatio,
      referenceCoordinates,
      settings.width,
      settings.showCounts,
      store.state.settings.theme,
      store.state.settings.backgroundColor
    ].join('|')

    if (drawKey === this.drawKey) {
      return
    }

    this.drawKey = drawKey
    this.draw(left, width, height)
  }

  private computeProfile(market: string, range) {
    this.profile = null
    this.message = null
    this.barsCount = 0

    if (!market) {
      this.message = 'Profilo: disponibile con un solo prodotto visibile'
      return
    }

    if (!range) {
      return
    }

    const bars = []

    for (const chunk of this.chart.chartCache.chunks) {
      for (const bar of chunk.bars) {
        if (
          bar.market === market &&
          bar.time >= range.from &&
          bar.time <= range.to
        ) {
          bars.push(bar)
        }
      }
    }

    const settings = this.settings

    this.profile = computePriceProfile(bars, {
      binSize: settings.binSize,
      valueArea: settings.valueArea / 100
    })
    this.barsCount = this.profile ? this.profile.bars : 0

    if (!this.profile) {
      this.message = 'Profilo: nessuna barra quotata nel periodo visibile'
    }
  }

  private draw(left: number, width: number, height: number) {
    const dpr = window.devicePixelRatio || 1
    const canvas = this.canvas
    const ctx = this.ctx

    canvas.style.left = left + 'px'
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const styles = getComputedStyle(document.documentElement)
    const textColor =
      styles.getPropertyValue('--theme-color-base').trim() || '#fff'
    const pocColor =
      styles.getPropertyValue('--theme-buy-base').trim() || '#3bca6d'
    const fontFamily =
      getComputedStyle(this.chart.chartElement).fontFamily || 'sans-serif'

    ctx.font = `11px ${fontFamily}`
    ctx.textBaseline = 'middle'

    if (!this.profile) {
      if (this.message) {
        ctx.fillStyle = textColor
        ctx.globalAlpha = 0.6
        ctx.textAlign = 'right'
        ctx.fillText(this.message, width - 8, height - 12)
        ctx.globalAlpha = 1
      }
      return
    }

    const api = this.chart.getPriceApi()

    if (!api) {
      return
    }

    const profile = this.profile
    const maxWidth = (width * this.settings.width) / 100
    const showCounts = this.settings.showCounts

    let pocY: number = null

    for (let i = 0; i < profile.bins.length; i++) {
      const bin = profile.bins[i]

      if (!bin.count) {
        continue
      }

      const top = api.priceToCoordinate(bin.to) as number
      const bottom = api.priceToCoordinate(bin.from) as number

      if (top === null || bottom === null || bottom < 0 || top > height) {
        continue
      }

      const y = Math.min(top, bottom)
      const h = Math.max(1, Math.abs(bottom - top) - 1)
      const w = Math.max(1, (bin.count / profile.maxCount) * maxWidth)
      const isPoc = i === profile.poc
      const inValueArea =
        i >= profile.valueArea.from && i <= profile.valueArea.to

      ctx.fillStyle = isPoc ? pocColor : textColor
      ctx.globalAlpha = isPoc ? 0.6 : inValueArea ? 0.3 : 0.12
      ctx.fillRect(width - w, y, w, h)

      if (isPoc) {
        pocY = y + h / 2
      }

      if (showCounts && h >= 10) {
        ctx.globalAlpha = 0.8
        ctx.fillStyle = textColor
        ctx.textAlign = 'right'
        ctx.fillText(String(bin.count), width - w - 3, y + h / 2)
      }
    }

    ctx.globalAlpha = 1

    // POC line across the profile
    if (pocY !== null) {
      ctx.strokeStyle = pocColor
      ctx.globalAlpha = 0.8
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(width - maxWidth, Math.round(pocY) + 0.5)
      ctx.lineTo(width, Math.round(pocY) + 0.5)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }

    // legend: everything shown is derived, say how
    const poc = profile.bins[profile.poc]
    const lines = [
      `Profilo ${this.barsCount} barre ${getTimeframeForHuman(
        this.chart.timeframe
      )} visibili · fascia ${numberFormat.format(profile.binSize)}`,
      `POC ${numberFormat.format(poc.from)}–${numberFormat.format(
        poc.to
      )} (${poc.count}) · area valore ${
        this.settings.valueArea
      }%: ${numberFormat.format(
        profile.bins[profile.valueArea.from].from
      )}–${numberFormat.format(profile.bins[profile.valueArea.to].to)}`
    ]

    ctx.fillStyle = textColor
    ctx.globalAlpha = 0.7
    ctx.textAlign = 'right'
    // bottom right: the top right corner is covered by the pane header
    lines.forEach((line, index) => {
      ctx.fillText(
        line,
        width - 8,
        height - 12 - (lines.length - 1 - index) * 14
      )
    })
    ctx.globalAlpha = 1
  }
}
