/**
 * Small helpers for the hand-drawn SVG charts of the agri panes.
 */

/** Round step (1, 2, 5 × 10^n) for about `count` ticks over `range` */
export function niceStep(range: number, count: number) {
  const raw = range / count
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  const normalized = raw / magnitude
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10

  return nice * magnitude
}
