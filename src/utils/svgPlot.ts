/**
 * Small helpers for the hand-drawn SVG charts of the agri panes.
 */

export interface PlotPoint {
  x: number
  y: number
}

/** Round step (1, 2, 5 × 10^n) for about `count` ticks over `range` */
export function niceStep(range: number, count: number) {
  const raw = range / count
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  const normalized = raw / magnitude
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10

  return nice * magnitude
}

/** Ticks multiple of a nice step between min and max */
export function niceTicks(min: number, max: number, count: number) {
  const step = niceStep(max - min, Math.max(2, count))
  const ticks: number[] = []

  for (let value = Math.ceil(min / step) * step; value <= max; value += step) {
    ticks.push(+value.toPrecision(12))
  }

  return ticks
}

/**
 * Split consecutive points into runs (a null breaks the line, never bridged)
 * and return SVG paths for runs of 2+ points and dots for isolated points.
 */
export function runsToPaths(points: (PlotPoint | null)[]): {
  paths: string[]
  dots: PlotPoint[]
} {
  const runs: PlotPoint[][] = []
  let run: PlotPoint[] = []

  for (const point of points) {
    if (!point) {
      if (run.length) {
        runs.push(run)
      }

      run = []
      continue
    }

    run.push(point)
  }

  if (run.length) {
    runs.push(run)
  }

  return {
    paths: runs
      .filter(r => r.length > 1)
      .map(
        r => 'M' + r.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')
      ),
    dots: runs.filter(r => r.length === 1).map(r => r[0])
  }
}

/** Closed area between two paths built on the same runs (upper, lower) */
export function bandPath(upper: string, lower: string) {
  const back = lower.slice(1).split('L').reverse().join('L')

  return `${upper}L${back}Z`
}
