import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  SeriesMarker,
  Time,
  createSeriesMarkers
} from 'lightweight-charts'
import { BrokenArea } from './brokenArea'
import { CloudArea } from './cloudArea'

const BUILT_IN = {
  line: LineSeries,
  area: AreaSeries,
  bar: BarSeries,
  baseline: BaselineSeries,
  candlestick: CandlestickSeries,
  histogram: HistogramSeries
}

const CUSTOM = {
  'cloud-area': CloudArea,
  'broken-area': BrokenArea
}

/** series of a plot type, as named in indicator models and stats buckets */
export function createPlotSeries(
  chart: IChartApi,
  type: string,
  options: any
): ISeriesApi<any> {
  const series: any = CUSTOM[type]
    ? chart.addCustomSeries(new CUSTOM[type](), options)
    : chart.addSeries(BUILT_IN[type], options)

  // indicator scripts call series[0].setMarkers()
  let markers: ISeriesMarkersPluginApi<Time>
  series.setMarkers = (data: SeriesMarker<Time>[]) => {
    markers = markers || createSeriesMarkers<Time>(series)
    markers.setMarkers(data)
  }

  return series
}

// distance in pixels within which the cursor grabs a price line
const PRICE_LINE_MAGNET = 16

export function findPriceLine(
  series: ISeriesApi<any>,
  price: number
): IPriceLine {
  const y = series.priceToCoordinate(price)

  return series
    .priceLines()
    .find(
      line =>
        Math.abs(series.priceToCoordinate(line.options().price) - y) <
        PRICE_LINE_MAGNET
    )
}

export function removeAllPriceLines(series: ISeriesApi<any>) {
  for (const line of [...series.priceLines()]) {
    series.removePriceLine(line)
  }
}
