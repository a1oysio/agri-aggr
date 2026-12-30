import { quantile } from './agriAnalysis'

/**
 * Colors of the heatmaps (monthly changes, market map). They never alter the
 * number shown, only how strong its background is.
 */

export type HeatCapMode = 'p95' | 'max' | 'manual'

export interface HeatColorState {
  // color intensity proportional to |%| (otherwise sign only)
  scaleColors: boolean
  upColor: string // '' = color of the theme
  downColor: string
  capMode: HeatCapMode
  capManual: number // %, used by capMode = manual
}

export const heatColorState: HeatColorState = {
  scaleColors: true,
  upColor: '',
  downColor: '',
  capMode: 'p95',
  capManual: 10
}

export const heatColorMutations = {
  TOGGLE_SCALE_COLORS(state) {
    state.scaleColors = !state.scaleColors
  },
  SET_HEAT_COLORS(state, { upColor, downColor }: Partial<HeatColorState>) {
    state.upColor = upColor
    state.downColor = downColor
  },
  SET_CAP_MODE(state, value: HeatCapMode) {
    state.capMode = value
  },
  SET_CAP_MANUAL(state, value: string) {
    if (+value > 0 && isFinite(+value)) {
      state.capManual = +value
    }
  }
}

/** |%| at which the color is full. 0 when there is nothing to color */
export function colorCap(
  values: (number | null)[],
  mode: HeatCapMode,
  manual: number
): number {
  if (mode === 'manual') {
    return manual
  }

  const sorted = values
    .filter(value => value !== null)
    .map(Math.abs)
    .sort((a, b) => a - b)
  const max = sorted[sorted.length - 1] || 0

  // p95 is 0 when almost nothing moved: fall back to the max
  return mode === 'max' ? max : quantile(sorted, 0.95) || max
}

export function heatStyle(
  pct: number | null,
  cap: number,
  settings: HeatColorState
) {
  if (!pct) {
    return null
  }

  const strength =
    settings.scaleColors && cap
      ? 15 + 60 * Math.min(1, Math.abs(pct) / cap)
      : 55
  const color =
    pct > 0
      ? settings.upColor || 'var(--theme-buy-base)'
      : settings.downColor || 'var(--theme-sell-base)'

  return {
    backgroundColor: `color-mix(in srgb, ${color} ${strength.toFixed(0)}%, transparent)`
  }
}
