export interface ReadingDayBook {
  bookId: string
  title: string
  ms: number
}

export interface ReadingDayRecord {
  /** Local calendar day, YYYY-MM-DD. */
  id: string
  totalMs: number
  books: ReadingDayBook[]
}

/** Missed weekdays kept from putting the fire out. Five per calendar month. */
export interface ReadingProtectionRecord {
  /** YYYY-MM */
  id: string
  coveredDays: string[]
}

export const MONTHLY_READING_PROTECTIONS = 5

export function dayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function monthKey(date: Date): string {
  return dayKey(date).slice(0, 7)
}

export function parseDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year || 1970, (month || 1) - 1, day || 1)
}

export function formatReadingDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`
  if (minutes > 0) return seconds > 0 && minutes < 10 ? `${minutes} min ${seconds} s` : `${minutes} min`
  return `${seconds} s`
}

/** Shade steps tuned to a healthy reading day: a few minutes, half an hour, about an hour, then long sessions. */
export const readingShadeLabels = [
  'Sem leitura',
  'Até 10 min',
  '10 a 30 min',
  '30 a 60 min',
  '1 h a 2 h',
  'Mais de 2 h',
] as const

export function readingLevel(ms: number): 0 | 1 | 2 | 3 | 4 | 5 {
  const minutes = ms / 60000
  if (minutes <= 0) return 0
  if (minutes < 10) return 1
  if (minutes < 30) return 2
  if (minutes < 60) return 3
  if (minutes < 120) return 4
  return 5
}
