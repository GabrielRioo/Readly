import type { ReadingDayRecord } from '../types/readingActivity.ts'
import { dayKey } from '../types/readingActivity.ts'

export interface ReadingRhythm {
  days: number
  lit: boolean
  /** Uncovered missed weekdays right before today. Two means the fire would go out. */
  recentMisses: string[]
}

export function readingRhythm(
  byDay: Map<string, ReadingDayRecord>,
  today: Date,
  covered: ReadonlySet<string> = new Set(),
): ReadingRhythm {
  let days = readOn(byDay, today) ? 1 : 0
  const cursor = startOfDay(today)
  cursor.setDate(cursor.getDate() - 1)
  let grace = 1

  for (let step = 0; step < 200; step += 1) {
    const key = dayKey(cursor)
    if (isWeekend(cursor)) {
      if (readOn(byDay, cursor)) {
        days += 1
        grace = 1
      }
      cursor.setDate(cursor.getDate() - 1)
      continue
    }

    if (readOn(byDay, cursor) || covered.has(key)) {
      if (readOn(byDay, cursor)) days += 1
      grace = 1
    } else if (grace > 0) {
      grace -= 1
    } else {
      break
    }
    cursor.setDate(cursor.getDate() - 1)
  }

  return { days, lit: days > 0, recentMisses: recentWeekdayMisses(byDay, today, covered) }
}

/** The missed weekday that a single protection can still bridge, when two blanks would end the rhythm. */
export function rescueDay(rhythm: ReadingRhythm): string | null {
  return rhythm.recentMisses.length === 2 ? rhythm.recentMisses[0]! : null
}

function recentWeekdayMisses(
  byDay: Map<string, ReadingDayRecord>,
  today: Date,
  covered: ReadonlySet<string>,
): string[] {
  const misses: string[] = []
  const cursor = startOfDay(today)
  cursor.setDate(cursor.getDate() - 1)

  for (let step = 0; step < 21; step += 1) {
    const key = dayKey(cursor)
    if (isWeekend(cursor)) {
      if (readOn(byDay, cursor)) break
      cursor.setDate(cursor.getDate() - 1)
      continue
    }
    if (readOn(byDay, cursor) || covered.has(key)) break
    misses.push(key)
    if (misses.length >= 3) break
    cursor.setDate(cursor.getDate() - 1)
  }

  return misses
}

function readOn(byDay: Map<string, ReadingDayRecord>, date: Date): boolean {
  return (byDay.get(dayKey(date))?.totalMs ?? 0) > 0
}

function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}
