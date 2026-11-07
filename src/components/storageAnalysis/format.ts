import { isValidMonthDay } from '@/utils/agriAnalysis'

/** "dd/mm" (UI) -> "MM-DD" (stored), null when not a valid day */
export function toMonthDay(value: string) {
  const match = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(value || '')

  if (!match) {
    return null
  }

  const monthDay = `${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`

  return isValidMonthDay(monthDay) ? monthDay : null
}

/** "MM-DD" -> "dd/mm" */
export function formatMonthDay(monthDay: string) {
  const [m, d] = monthDay.split('-')
  return `${d}/${m}`
}

/** "YYYY-MM-DD" -> "dd/mm/yyyy" */
export function formatDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

/** Cost unit of a price unit: EUR/t -> €/t (null if not in EUR) */
export function costUnitOf(unit: string) {
  if (!unit || unit.indexOf('EUR/') !== 0) {
    return null
  }

  return '€/' + unit.slice(4)
}
