/**
 * Imbalance: price range skipped between a quotation and the previous one, and
 * what later bars leave of it. Ranges are the published low/high, not midpoints.
 * Unquoted bars are skipped, so a gap may span weeks without a bulletin.
 */

export interface ImbalanceBar {
  time: number
  low?: number
  high?: number
}

/** one rectangle: a price range still open from `from` until `to` */
export interface ImbalanceZone {
  from: number
  to: number | null
  low: number
  high: number
  up: boolean
}

/**
 * @param minPct minimum height of the original gap, in % of its lower edge
 */
export function computeImbalances(bars: ImbalanceBar[], minPct = 0) {
  const zones: ImbalanceZone[] = []
  let open: ImbalanceZone[] = []
  let previous: ImbalanceZone = null

  for (const { time, low: a, high: b } of bars) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      continue
    }

    // Bologna and Torino have rows with low > high
    const low = Math.min(a, b)
    const high = Math.max(a, b)
    const next: ImbalanceZone[] = []

    for (const zone of open) {
      if (high <= zone.low || low >= zone.high) {
        next.push(zone)
        continue
      }

      zones.push({ ...zone, to: time })

      if (low > zone.low) {
        next.push({ ...zone, from: time, high: low })
      }

      if (high < zone.high) {
        next.push({ ...zone, from: time, low: high })
      }
    }

    if (previous) {
      const up = low > previous.high
      const bottom = up ? previous.high : high
      const top = up ? low : previous.low

      if (top > bottom && ((top - bottom) / bottom) * 100 >= minPct) {
        next.push({ from: previous.from, to: null, low: bottom, high: top, up })
      }
    }

    open = next
    previous = { from: time, to: null, low, high, up: false }
  }

  return zones.concat(open)
}
