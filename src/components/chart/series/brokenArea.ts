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

export interface BrokenAreaData extends CustomData<Time> {
  higherValue?: number
  lowerValue?: number
  label?: string
  extendRight?: boolean
}

export interface BrokenAreaOptions extends CustomSeriesOptions {
  strokeColor: string
  strokeWidth: number
}

/**
 * Horizontal areas drawn by indicator scripts: a new area starts at each hole
 * or color change; extendRight carries it to the right edge.
 */
export class BrokenArea
  implements ICustomSeriesPaneView<Time, BrokenAreaData, BrokenAreaOptions>
{
  private data: PaneRendererCustomData<Time, BrokenAreaData>
  private options: BrokenAreaOptions

  renderer() {
    return {
      draw: (target, priceToY: PriceToCoordinateConverter) =>
        target.useMediaCoordinateSpace(({ context, mediaSize }) =>
          this.draw(context, mediaSize.width, priceToY)
        )
    }
  }

  update(
    data: PaneRendererCustomData<Time, BrokenAreaData>,
    options: BrokenAreaOptions
  ) {
    this.data = data
    this.options = options
  }

  priceValueBuilder({ higherValue, lowerValue }: BrokenAreaData) {
    return [higherValue, lowerValue, higherValue]
  }

  isWhitespace(
    data: BrokenAreaData | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time> {
    const { higherValue, lowerValue } = data as BrokenAreaData

    return !Number.isFinite(higherValue) || !Number.isFinite(lowerValue)
  }

  defaultOptions(): BrokenAreaOptions {
    return {
      ...customSeriesDefaultOptions,
      color: 'rgba(41, 98, 255, 0.01)',
      strokeColor: '',
      strokeWidth: 0
    }
  }

  private draw(
    ctx: CanvasRenderingContext2D,
    right: number,
    priceToY: PriceToCoordinateConverter
  ) {
    const { color, strokeColor, strokeWidth } = this.options
    const runs = splitOnGaps(this.data, (a, b) => a.barColor !== b.barColor)

    for (const bars of runs) {
      const first = bars[0].originalData
      // the library moves the point color here (series color when unset)
      const fill = bars[0].barColor
      const last = bars[bars.length - 1]
      const edge = bars.map(bar => ({ x: bar.x, data: bar.originalData }))

      if (first.extendRight) {
        edge.push({ x: right, data: last.originalData })
      }

      ctx.beginPath()
      for (const { x, data } of edge) {
        ctx.lineTo(x, priceToY(data.higherValue))
      }
      for (let i = edge.length - 1; i >= 0; i--) {
        ctx.lineTo(edge[i].x, priceToY(edge[i].data.lowerValue))
      }
      ctx.closePath()

      ctx.fillStyle = fill
      ctx.fill()

      if (strokeWidth || first.higherValue === first.lowerValue) {
        // a zero height area is a horizontal line
        ctx.strokeStyle =
          first.higherValue === first.lowerValue ? fill : strokeColor || color
        ctx.lineWidth = strokeWidth || 1
        ctx.stroke()
      }

      if (first.label !== undefined) {
        ctx.fillStyle = strokeColor || fill
        ctx.fillText(first.label, bars[0].x, priceToY(first.higherValue) - 4)
      }
    }
  }
}
