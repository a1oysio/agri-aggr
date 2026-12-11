/**
 * Runs of consecutive time points among the visible bars. A jump in the logical index is an unquoted week: never bridge it.
 */
export function splitOnGaps<T extends { time: number }>(
  data: {
    bars: readonly T[]
    visibleRange: { from: number; to: number } | null
  },
  isBreak?: (previous: T, bar: T) => boolean
): T[][] {
  const runs: T[][] = []

  if (!data.visibleRange) {
    return runs
  }

  // x is only computed for the visible range: bars outside it are stale
  const bars = data.bars.slice(data.visibleRange.from, data.visibleRange.to)

  bars.forEach((bar, i) => {
    const previous = bars[i - 1]

    if (
      !previous ||
      bar.time - previous.time > 1 ||
      (isBreak && isBreak(previous, bar))
    ) {
      runs.push([])
    }

    runs[runs.length - 1].push(bar)
  })

  return runs
}
