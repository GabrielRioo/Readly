import { useEffect, useMemo, useState } from 'react'
import { listBooks } from '../../../services/bookStorage.ts'
import { listReadingDays, listReadingProtections } from '../../../services/readingActivityStorage.ts'
import { isCardDue } from '../../../services/srsService.ts'
import { listVocabulary } from '../../../services/vocabularyStorage.ts'
import type { VocabularyRecord } from '../../../types/vocabulary.ts'
import type { ReadingDayRecord } from '../../../types/readingActivity.ts'
import { dayKey, monthKey } from '../../../types/readingActivity.ts'
import { readingRhythm } from '../../../utils/readingRhythm.ts'
import { isBookFinished } from '../../../utils/text.ts'
import type { BookSummary } from '../../../types/book.ts'

export function useReadingStats(goalMinutes: number) {
  const [days, setDays] = useState<ReadingDayRecord[]>([])
  const [coveredDays, setCoveredDays] = useState<string[]>([])
  const [savedWords, setSavedWords] = useState(0)
  const [flashcards, setFlashcards] = useState<FlashcardStats>(EMPTY_FLASHCARDS)
  const [booksInLibrary, setBooksInLibrary] = useState(0)
  const [finishedBooks, setFinishedBooks] = useState(0)
  const [readingBooks, setReadingBooks] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    Promise.all([listReadingDays(), listReadingProtections(), listVocabulary(), listBooks()])
      .then(([rows, covered, words, books]) => {
        if (!active) return
        setDays(rows)
        setCoveredDays(covered)
        const shelf = countShelf(books)
        setSavedWords(words.length)
        setFlashcards(countFlashcards(words))
        setBooksInLibrary(books.length)
        setFinishedBooks(shelf.finished)
        setReadingBooks(shelf.reading)
        setStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [])

  const stats = useMemo(() => buildStats(days, coveredDays, goalMinutes), [coveredDays, days, goalMinutes])

  return { status, savedWords, booksInLibrary, finishedBooks, readingBooks, flashcards, ...stats }
}

export interface FlashcardStats {
  deck: number
  known: number
  due: number
  learning: number
  reviewing: number
  lapses: number
  reviewedToday: number
}

const EMPTY_FLASHCARDS: FlashcardStats = {
  deck: 0,
  known: 0,
  due: 0,
  learning: 0,
  reviewing: 0,
  lapses: 0,
  reviewedToday: 0,
}

function countFlashcards(words: VocabularyRecord[], now = Date.now()): FlashcardStats {
  const today = dayKey(new Date(now))
  const stats = { ...EMPTY_FLASHCARDS }
  for (const word of words) {
    if (word.knownAt) {
      stats.known += 1
      continue
    }
    stats.deck += 1
    if ((word.repetitions ?? 0) === 0) stats.learning += 1
    else stats.reviewing += 1
    if (isCardDue(word, now)) stats.due += 1
    stats.lapses += word.lapses ?? 0
    if (word.lastReviewedAt && dayKey(new Date(word.lastReviewedAt)) === today) stats.reviewedToday += 1
  }
  return stats
}

function buildStats(days: ReadingDayRecord[], coveredDays: string[], goalMinutes: number) {
  const today = new Date()
  const todayId = dayKey(today)
  const month = monthKey(today)
  const weekStart = dayKey(startOfWeek(today))
  const goalMs = goalMinutes * 60 * 1000
  const byDay = new Map(days.map((day) => [day.id, day]))
  const rhythm = readingRhythm(byDay, today, new Set(coveredDays))

  const readDays = days.filter((day) => day.totalMs > 0)
  const totalMs = readDays.reduce((sum, day) => sum + day.totalMs, 0)
  const longest = readDays.reduce<ReadingDayRecord | null>(
    (best, day) => (!best || day.totalMs > best.totalMs ? day : best),
    null,
  )
  const monthDays = readDays.filter((day) => day.id.startsWith(month))
  const weekDays = readDays.filter((day) => day.id >= weekStart && day.id <= todayId)
  const todayMs = byDay.get(todayId)?.totalMs ?? 0

  const books = new Map<string, { bookId: string; title: string; ms: number }>()
  for (const day of readDays) {
    for (const book of day.books) {
      const current = books.get(book.bookId)
      books.set(book.bookId, {
        bookId: book.bookId,
        title: book.title,
        ms: (current?.ms ?? 0) + book.ms,
      })
    }
  }

  return {
    todayMs,
    weekBars: buildWeekBars(byDay, today),
    weekMs: weekDays.reduce((sum, day) => sum + day.totalMs, 0),
    weekDays: weekDays.length,
    monthMs: monthDays.reduce((sum, day) => sum + day.totalMs, 0),
    monthDays: monthDays.length,
    monthGoalDays: monthDays.filter((day) => day.totalMs >= goalMs).length,
    totalMs,
    readDayCount: readDays.length,
    goalDays: readDays.filter((day) => day.totalMs >= goalMs).length,
    averageMs: readDays.length > 0 ? totalMs / readDays.length : 0,
    longest,
    rhythmDays: rhythm.days,
    protectionsUsed: coveredDays.length,
    topBooks: [...books.values()].sort((a, b) => b.ms - a.ms).slice(0, 5),
  }
}

const WEEKDAY_LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const

export interface WeekBar {
  id: string
  label: string
  ms: number
  isToday: boolean
}

function buildWeekBars(byDay: Map<string, ReadingDayRecord>, today: Date): WeekBar[] {
  const start = startOfWeek(today)
  const todayId = dayKey(today)
  return WEEKDAY_LABELS.map((label, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    const id = dayKey(date)
    return { id, label, ms: byDay.get(id)?.totalMs ?? 0, isToday: id === todayId }
  })
}

function countShelf(books: BookSummary[]): { finished: number; reading: number } {
  let finished = 0
  let reading = 0
  for (const book of books) {
    if (isBookFinished(book.progress)) finished += 1
    else if (book.progress > 0) reading += 1
  }
  return { finished, reading }
}

function startOfWeek(today: Date): Date {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return date
}
