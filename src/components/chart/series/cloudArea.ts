import {
  CustomData,
  CustomSeriesOptions,
  CustomSeriesWhitespaceData,
  ICustomSeriesPaneView,
  PaneRendererCustomData,
  PriceToCoordinateConverter,
  Time,
  customSeriesDefaultOptions
} from 'lightweight-charts'
import { splitOnGaps } from './gaps'

export interface CloudAreaData extends CustomData<Time> {
  higherValue?: number
  lowerValue?: number
}

export interface CloudAreaOptions extends CustomSeriesOptions {
  positiveColor: string
  negativeColor: string
  higherLineColor: string
  higherLineStyle: number
  higherLineWidth: number
  lowerLineColor: string
  lowerLineStyle: number
  lowerLineWidth: number
}

type Point = { x: number; high: number; low: number }

/** canvas dash pattern of a lightweight-charts LineStyle */
const dash = (style: number, width: number) =>
  [
    [],
    [width, width],
    [2 * width, 2 * width],
    [6 * width, 6 * width],
    [width, 4 * width]
  ][style] || []

/**
 * Filled area between two values, colored by which one is on top, with a line
 * on each side. Broken at unquoted weeks (no bridging of holes).
 */
export class CloudArea
  implements ICustomSeriesPaneView<Time, CloudAreaData, CloudAreaOptions>
{
  private data: PaneRendererCustomData<Time, CloudAreaData>
  private options: CloudAreaOptions

  renderer() {
    return {
      draw: (target, priceToY: PriceToCoordinateConverter) =>
        target.useMediaCoordinateSpace(({ context }) =>
          this.draw(context, priceToY)
        )
    }
  }

  update(
    data: PaneRendererCustomData<Time, CloudAreaData>,
    options: CloudAreaOptions
  ) {
    this.data = data
    this.options = options
  }

  priceValueBuilder({ higherValue, lowerValue }: CloudAreaData) {
    return [higherValue, lowerValue, higherValue]
  }

  isWhitespace(
    data: CloudAreaData | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time> {
    const { higherValue, lowerValue } = data as CloudAreaData

    return !Number.isFinite(higherValue) || !Number.isFinite(lowerValue)
  }

  defaultOptions(): CloudAreaOptions {
    return {
      ...customSeriesDefaultOptions,
      positiveColor: 'rgba(76, 175, 80, 0.1)',
      negativeColor: 'rgba(255, 82, 82, 0.1)',
      higherLineColor: '#4CAF50',
      higherLineStyle: 0,
      higherLineWidth: 1,
      lowerLineColor: '#FF5252',
      lowerLineStyle: 0,
      lowerLineWidth: 1
    }
  }

  private draw(
    ctx: CanvasRenderingContext2D,
    priceToY: PriceToCoordinateConverter
  ) {
    const options = this.options

    for (const bars of splitOnGaps(this.data)) {
      const points: Point[] = bars.map(bar => ({
        x: bar.x,
        high: priceToY(bar.originalData.higherValue),
        low: priceToY(bar.originalData.lowerValue)
      }))

      if (points.length === 1) {
        // an isolated week still has to be visible
        const half = this.data.barSpacing / 2
        points.push({ ...points[0], x: points[0].x + half })
        points[0] = { ...points[0], x: points[0].x - half }
      }

      for (let i = 1; i < points.length; i++) {
        this.fill(ctx, points[i - 1], points[i])
      }

      for (const side of ['higher', 'lower']) {
        const width = options[side + 'LineWidth']

        ctx.beginPath()
        for (const point of points) {
          ctx.lineTo(point.x, side === 'higher' ? point.high : point.low)
        }
        ctx.strokeStyle = options[side + 'LineColor']
        ctx.lineWidth = width
        ctx.setLineDash(dash(options[side + 'LineStyle'], width))
        ctx.stroke()
      }

      ctx.setLineDash([])
    }
  }

  /** one segment of the cloud, split where the two lines cross */
  private fill(ctx: CanvasRenderingContext2D, a: Point, b: Point) {
    // y grows downwards: positive when the "higher" value is on top
    const da = a.low - a.high
    const db = b.low - b.high
    const polygon = (color: string, ...vertices: number[][]) => {
      ctx.beginPath()
      for (const [x, y] of vertices) {
        ctx.lineTo(x, y)
      }
      ctx.fillStyle = color
      ctx.fill()
    }
    const color = (delta: number) =>
      delta >= 0 ? this.options.positiveColor : this.options.negativeColor

    if (da * db >= 0) {
      polygon(
        color(da + db),
        [a.x, a.high],
        [b.x, b.high],
        [b.x, b.low],
        [a.x, a.low]
      )
      return
    }

    const t = da / (da - db)
    const cross = [a.x + (b.x - a.x) * t, a.high + (b.high - a.high) * t]

    polygon(color(da), [a.x, a.high], cross, [a.x, a.low])
    polygon(color(db), cross, [b.x, b.high], [b.x, b.low])
  }
}
