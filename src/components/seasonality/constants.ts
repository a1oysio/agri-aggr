export const MONTHS = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic'
]

export const MONTHS_FULL = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre'
]

// band and median are drawn only where at least this many past seasons are
// quoted in the same ISO week (fewer values are not a distribution)
export const SEASONAL_MIN_SEASONS = 3

// one color per season, by starting year modulo 10: a year keeps its color
// whatever the product or the history. Order checked (dataviz validator) for
// contrast on dark and light backgrounds and for color blindness between
// consecutive years, 10th to 1st included.
const SEASON_COLORS = [
  '#2a78d6',
  '#da751a',
  '#0a93b5',
  '#d64a3a',
  '#0f9f7a',
  '#a8800f',
  '#d6569a',
  '#b0602a',
  '#7a63d8',
  '#4f9a26'
]

export function getSeasonColor(
  year: number,
  custom: { [year: number]: string } = {}
) {
  return custom[year] || SEASON_COLORS[year % SEASON_COLORS.length]
}
