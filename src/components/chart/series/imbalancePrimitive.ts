import {
  IPrimitivePaneRenderer,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'
import { computeImbalances, ImbalanceZone } from '@/utils/imbalance'

/**
 * Open gaps drawn under the candles, computed from the bars of the series it is
 * attached to. Options (threshold, colors) are read from the series options.
 */
export class ImbalancePrimitive implements ISeriesPrimitive<Time> {
  private attachment: SeriesAttachedParameter<Time>
  private zones: ImbalanceZone[]
  private minPct: number

  private views = [
    {
      zOrder: () => 'bottom' as const,
      renderer: (): IPrimitivePaneRenderer => ({
        draw: target =>
          target.useMediaCoordinateSpace(({ context, mediaSize }) =>
            this.draw(context, mediaSize.width)
          )
      })
    }
  ]

  attached(attachment: SeriesAttachedParameter<Time>) {
    this.attachment = attachment
    attachment.series.subscribeDataChanged(this.onDataChanged)
  }

  detached() {
    this.attachment.series.unsubscribeDataChanged(this.onDataChanged)
    this.attachment = null
  }

  paneViews() {
    return this.views
  }

  private onDataChanged = () => {
    this.zones = null
    this.attachment.requestUpdate()
  }

  private draw(ctx: CanvasRenderingContext2D, width: number) {
    const { chart, series } = this.attachment
    const options = series.options() as any
    const minPct = options.minGapPct ?? 2

    if (!this.zones || minPct !== this.minPct) {
      this.minPct = minPct
      this.zones = computeImbalances(series.data() as any, minPct)
    }

    const timeScale = chart.timeScale()

    for (const zone of this.zones) {
      const x1 = timeScale.timeToCoordinate(zone.from as any)
      const x2 =
        zone.to === null ? width : timeScale.timeToCoordinate(zone.to as any)
      const y1 = series.priceToCoordinate(zone.high)
      const y2 = series.priceToCoordinate(zone.low)

      if (x1 === null || x2 === null || y1 === null || y2 === null) {
        continue
      }

      ctx.fillStyle = zone.up ? options.gapUpColor : options.gapDownColor
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1)
    }
  }
}
