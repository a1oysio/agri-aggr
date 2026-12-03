/**
 * Chart drawings: types and pure geometry (no DOM, no chart).
 * Anchors are stored as time (UTC seconds) and price, never as pixels.
 */

export type DrawingType = 'hline' | 'rect'
export type DrawingDash = 'solid' | 'dashed' | 'dotted'

export interface Drawing {
  id: string
  type: DrawingType
  price: number
  price2?: number
  time?: number
  time2?: number
  color: string
  width: number
  dash: DrawingDash
}

export interface PixelShape {
  type: DrawingType
  x1?: number
  y1: number
  x2?: number
  y2?: number
}

/** part of a drawing under the mouse: whole shape or one rectangle corner */
export type Handle = 'move' | 'c11' | 'c12' | 'c21' | 'c22'

/**
 * Fractional bar index of a time. Times between two bars are interpolated,
 * times outside the data are extrapolated with the neighbouring bar spacing,
 * so an anchor survives a timeframe change even if its bar no longer exists.
 */
export function timeToLogical(times: number[], time: number) {
  const last = times.length - 1

  if (time <= times[0]) {
    return (time - times[0]) / (times[1] - times[0])
  }

  if (time >= times[last]) {
    return last + (time - times[last]) / (times[last] - times[last - 1])
  }

  let low = 0
  let high = last

  while (high - low > 1) {
    const middle = (low + high) >> 1

    if (times[middle] <= time) {
      low = middle
    } else {
      high = middle
    }
  }

  return low + (time - times[low]) / (times[high] - times[low])
}

export function logicalToTime(times: number[], logical: number) {
  const last = times.length - 1
  const i = Math.min(last - 1, Math.max(0, Math.floor(logical)))

  return Math.round(times[i] + (logical - i) * (times[i + 1] - times[i]))
}

/**
 * Rectangles are grabbed by corners or border; the inside only when already
 * selected, so a large rectangle does not block panning the chart.
 */
export function hitTest(
  shape: PixelShape,
  x: number,
  y: number,
  selected = false,
  tolerance = 5
): Handle | null {
  const near = (a: number, b: number) => Math.abs(a - b) <= tolerance

  if (shape.type === 'hline') {
    return near(y, shape.y1) ? 'move' : null
  }

  for (const cx of [1, 2]) {
    for (const cy of [1, 2]) {
      if (near(x, shape['x' + cx]) && near(y, shape['y' + cy])) {
        return `c${cx}${cy}` as Handle
      }
    }
  }

  const left = Math.min(shape.x1, shape.x2)
  const right = Math.max(shape.x1, shape.x2)
  const top = Math.min(shape.y1, shape.y2)
  const bottom = Math.max(shape.y1, shape.y2)

  if (
    x < left - tolerance ||
    x > right + tolerance ||
    y < top - tolerance ||
    y > bottom + tolerance
  ) {
    return null
  }

  const onBorder =
    near(x, left) || near(x, right) || near(y, top) || near(y, bottom)

  return onBorder || selected ? 'move' : null
}
