import { formatMarketPrice, marketDecimals } from '@/services/productsService'
import dialogService from '@/services/dialogService'
import store from '@/store'
import {
  Drawing,
  Handle,
  hitTest,
  logicalToTime,
  PixelShape,
  timeToLogical
} from '@/utils/drawings'
import { randomString } from '@/utils/helpers'
import ui from './drawingsUi'
import type Chart from './chart'

const DASHES = { solid: [], dashed: [8, 5], dotted: [2, 4] }

interface Geometry {
  left: number
  width: number
  height: number
  api: any
  times: number[]
  x0: number
  spacing: number
}

/**
 * Canvas drawn above the chart with the user's lines and rectangles (the
 * lightweight-charts fork has no primitives API, see tpoOverlay.ts), plus the
 * mouse handling to place, select, move and resize them.
 */
export default class DrawingsOverlay {
  private canvas: HTMLCanvasElement
  private data: { [serieId: string]: any[] } = {}
  private raf: number
  private lastSignature: string
  private mouse: { x: number; y: number }
  /** first corner of a rectangle being placed */
  private anchor: { time: number; price: number }
  private drag: {
    id: string
    handle: Handle
    start: { time: number; price: number }
    original: Drawing
  }

  constructor(private chart: Chart) {
    const element = chart.chartElement

    if (getComputedStyle(element).position === 'static') {
      element.style.position = 'relative'
    }

    this.canvas = document.createElement('canvas')
    this.canvas.style.cssText =
      'position:absolute;left:0;top:0;pointer-events:none;z-index:4'
    element.appendChild(this.canvas)

    // capture phase: a click on a drawing must not start panning the chart
    element.addEventListener('mousedown', this.onMouseDown, true)
    element.addEventListener('mousemove', this.onMouseMove)
    element.addEventListener('contextmenu', this.onContextMenu, true)
    document.addEventListener('keydown', this.onKeyDown)

    this.loop()
  }

  destroy() {
    const element = this.chart.chartElement

    cancelAnimationFrame(this.raf)
    element.removeEventListener('mousedown', this.onMouseDown, true)
    element.removeEventListener('mousemove', this.onMouseMove)
    element.removeEventListener('contextmenu', this.onContextMenu, true)
    document.removeEventListener('keydown', this.onKeyDown)
    this.endDrag()
    this.release()
    this.canvas.remove()
  }

  /** series computed by the indicators (Chart.replaceData): bar times */
  setData(seriesData: { [serieId: string]: any[] }) {
    Object.assign(this.data, seriesData)
    this.lastSignature = null
  }

  private get market(): string {
    const pane = store.state.panes.panes[this.chart.paneId]

    return pane && pane.markets ? pane.markets[0] : null
  }

  private get drawings(): Drawing[] {
    return (store.state as any).drawings.byMarket[this.market] || []
  }

  private get tool() {
    return ui.tool && ui.tool.paneId === this.chart.paneId ? ui.tool.type : null
  }

  private get selectedId() {
    return ui.selected && ui.selected.paneId === this.chart.paneId
      ? ui.selected.id
      : null
  }

  private release() {
    if (this.tool) {
      ui.tool = null
    }

    if (this.selectedId) {
      ui.selected = null
    }
  }

  private geometry(): Geometry {
    const chart = this.chart.chartInstance
    const api = chart && (this.chart.getPriceApi() as any)
    const bars = api && this.data[api.id]

    if (!bars || bars.length < 2) {
      return null
    }

    const times = bars.map(b => b.time)
    const timeScale = chart.timeScale()
    const x0 = timeScale.timeToCoordinate(times[0])
    const x1 = timeScale.timeToCoordinate(times[times.length - 1])

    if (x0 === null || x1 === null) {
      return null
    }

    return {
      api,
      times,
      x0,
      spacing: (x1 - x0) / (times.length - 1),
      left: chart.priceScale('left').width(),
      width: timeScale.width(),
      height: this.chart.chartElement.clientHeight - timeScale.height()
    }
  }

  private toX(g: Geometry, time: number) {
    return (
      g.left +
      g.x0 +
      timeToLogical(g.times, time + this.chart.timezoneOffset) * g.spacing
    )
  }

  private toShape(g: Geometry, d: Drawing): PixelShape {
    if (d.type === 'hline') {
      return { type: d.type, y1: g.api.priceToCoordinate(d.price) }
    }

    return {
      type: d.type,
      x1: this.toX(g, d.time),
      y1: g.api.priceToCoordinate(d.price),
      x2: this.toX(g, d.time2),
      y2: g.api.priceToCoordinate(d.price2)
    }
  }

  private position(event: MouseEvent) {
    const { left, top } = this.chart.chartElement.getBoundingClientRect()

    return { x: event.clientX - left, y: event.clientY - top }
  }

  private inPane(g: Geometry, { x, y }) {
    return x >= g.left && x <= g.left + g.width && y >= 0 && y <= g.height
  }

  /** time and price under a pixel, price rounded to the product precision */
  private toPoint(g: Geometry, { x, y }) {
    const decimals = marketDecimals[this.market]
    const price = g.api.coordinateToPrice(y)

    return {
      time:
        logicalToTime(g.times, (x - g.left - g.x0) / g.spacing) -
        this.chart.timezoneOffset,
      price: +price.toFixed(typeof decimals === 'number' ? decimals : 2)
    }
  }

  private findAt(g: Geometry, { x, y }) {
    const drawings = this.drawings.slice().reverse()

    // the selected drawing wins over the ones on top of it
    drawings.sort(
      (a, b) =>
        Number(b.id === this.selectedId) - Number(a.id === this.selectedId)
    )

    for (const drawing of drawings) {
      const handle = hitTest(
        this.toShape(g, drawing),
        x,
        y,
        drawing.id === this.selectedId
      )

      if (handle) {
        return { drawing, handle }
      }
    }

    return null
  }

  private onMouseDown = (event: MouseEvent) => {
    if (event.button || event.shiftKey || dialogService.hasDialogOpened) {
      return
    }

    const g = this.geometry()
    const position = this.position(event)

    if (!g || !this.inPane(g, position)) {
      return
    }

    if (this.tool) {
      event.stopPropagation()
      event.preventDefault()
      this.place(this.toPoint(g, position))
      return
    }

    const hit = this.findAt(g, position)

    if (!hit) {
      if (this.selectedId) {
        ui.selected = null
      }
      return
    }

    event.stopPropagation()
    event.preventDefault()
    ui.selected = { paneId: this.chart.paneId, id: hit.drawing.id }
    this.drag = {
      id: hit.drawing.id,
      handle: hit.handle,
      start: this.toPoint(g, position),
      original: { ...hit.drawing }
    }
    window.addEventListener('mousemove', this.onDrag)
    window.addEventListener('mouseup', this.endDrag)
  }

  private place(point: { time: number; price: number }) {
    const type = this.tool

    if (type === 'rect' && !this.anchor) {
      this.anchor = point
      return
    }

    const drawing: Drawing = {
      id: randomString(8),
      type,
      ...(store.state as any).drawings.styles[type],
      ...(type === 'rect'
        ? {
            time: this.anchor.time,
            price: this.anchor.price,
            time2: point.time,
            price2: point.price
          }
        : { price: point.price })
    }

    store.commit('drawings/ADD_DRAWING', { market: this.market, drawing })

    // back to the normal crosshair
    this.anchor = null
    ui.tool = null
    ui.selected = { paneId: this.chart.paneId, id: drawing.id }
  }

  private onDrag = (event: MouseEvent) => {
    const g = this.geometry()

    if (!g || !this.drag) {
      return
    }

    const point = this.toPoint(g, this.position(event))
    const { original, start, handle } = this.drag
    const changes: Partial<Drawing> = {}

    if (original.type === 'hline') {
      changes.price = +(original.price + point.price - start.price).toFixed(4)
    } else if (handle === 'move') {
      const dt = point.time - start.time
      const dp = point.price - start.price
      changes.time = original.time + dt
      changes.time2 = original.time2 + dt
      changes.price = +(original.price + dp).toFixed(4)
      changes.price2 = +(original.price2 + dp).toFixed(4)
    } else {
      changes[handle[1] === '1' ? 'time' : 'time2'] = point.time
      changes[handle[2] === '1' ? 'price' : 'price2'] = point.price
    }

    store.commit('drawings/UPDATE_DRAWING', {
      market: this.market,
      id: this.drag.id,
      changes
    })
  }

  private endDrag = () => {
    this.drag = null
    window.removeEventListener('mousemove', this.onDrag)
    window.removeEventListener('mouseup', this.endDrag)
  }

  private onMouseMove = (event: MouseEvent) => {
    this.mouse = this.position(event)

    const g = this.geometry()

    if (!g) {
      return
    }

    let cursor = ''

    if (this.tool) {
      cursor = 'crosshair'
    } else {
      const hit = this.inPane(g, this.mouse) && this.findAt(g, this.mouse)

      if (hit) {
        cursor = hit.handle === 'move' ? 'move' : 'pointer'
      }
    }

    // the chart library sets its own cursor on inner elements
    this.chart.chartElement.classList.toggle('-drawing-hover', !!cursor)
    this.chart.chartElement.style.setProperty('--drawing-cursor', cursor)
  }

  private cancelTool() {
    this.anchor = null
    ui.tool = null
    this.chart.chartElement.classList.remove('-drawing-hover')
  }

  private onContextMenu = (event: MouseEvent) => {
    if (this.tool) {
      event.preventDefault()
      event.stopPropagation()
      this.cancelTool()
    }
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement

    if (
      dialogService.hasDialogOpened ||
      /^(input|textarea|select)$/i.test(target.tagName) ||
      target.isContentEditable
    ) {
      return
    }

    if (event.key === 'Escape') {
      if (this.tool) {
        this.cancelTool()
      } else if (this.selectedId) {
        ui.selected = null
      }
    } else if (
      (event.key === 'Delete' || event.key === 'Backspace') &&
      this.selectedId
    ) {
      store.commit('drawings/REMOVE_DRAWING', {
        market: this.market,
        id: this.selectedId
      })
      ui.selected = null
    }
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)

    if (!(store.state as any).drawings) {
      return
    }

    if (!this.tool) {
      this.anchor = null

      if (!this.drawings.length) {
        // nothing to draw: clear the canvas once, then stay idle
        if (this.lastSignature !== 'empty') {
          this.lastSignature = 'empty'
          this.draw(null, [])
        }
        return
      }
    }

    const g = this.geometry()
    const drawings = g ? this.drawings : []
    // the library does not tell when the price scale moves: probe it
    const signature = JSON.stringify([
      g && [
        g.x0,
        g.spacing,
        g.left,
        g.width,
        g.height,
        g.api.priceToCoordinate(100),
        g.api.priceToCoordinate(200),
        this.chart.chartElement.clientWidth
      ],
      drawings,
      this.selectedId,
      this.tool,
      this.tool && this.mouse
    ])

    if (signature !== this.lastSignature) {
      this.lastSignature = signature
      this.draw(g, drawings)
    }
  }

  private draw(g: Geometry, drawings: Drawing[]) {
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

    if (!g) {
      return
    }

    ctx.save()
    ctx.beginPath()
    ctx.rect(g.left, 0, g.width, g.height)
    ctx.clip()

    for (const drawing of drawings) {
      this.drawShape(ctx, g, drawing, drawing.id === this.selectedId)
    }

    // preview of the drawing being placed
    if (this.tool && this.mouse && this.inPane(g, this.mouse)) {
      const point = this.toPoint(g, this.mouse)
      const style = (store.state as any).drawings.styles[this.tool]

      if (this.tool === 'hline') {
        this.drawShape(ctx, g, { ...style, type: 'hline', price: point.price })
      } else if (this.anchor) {
        this.drawShape(ctx, g, {
          ...style,
          type: 'rect',
          time: this.anchor.time,
          price: this.anchor.price,
          time2: point.time,
          price2: point.price
        })
      }
    }

    ctx.restore()
  }

  private drawShape(
    ctx: CanvasRenderingContext2D,
    g: Geometry,
    drawing: Drawing,
    selected = false
  ) {
    const s = this.toShape(g, drawing)

    ctx.strokeStyle = drawing.color
    ctx.fillStyle = drawing.color
    ctx.lineWidth = drawing.width
    ctx.setLineDash(DASHES[drawing.dash])

    const handles: [number, number][] = []

    if (s.type === 'hline') {
      ctx.beginPath()
      ctx.moveTo(g.left, s.y1)
      ctx.lineTo(g.left + g.width, s.y1)
      ctx.stroke()

      // level chosen by the user, not a quotation
      const label = String(formatMarketPrice(drawing.price, this.market))
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'bottom'
      ctx.fillText(label, g.left + g.width - 4, s.y1 - 2)

      handles.push([g.left + g.width / 2, s.y1])
    } else {
      ctx.globalAlpha = 0.12
      ctx.fillRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1)
      ctx.globalAlpha = 1
      ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1)

      handles.push([s.x1, s.y1], [s.x1, s.y2], [s.x2, s.y1], [s.x2, s.y2])
    }

    if (selected) {
      ctx.setLineDash([])

      for (const [x, y] of handles) {
        ctx.fillRect(x - 4, y - 4, 8, 8)
      }
    }
  }
}
