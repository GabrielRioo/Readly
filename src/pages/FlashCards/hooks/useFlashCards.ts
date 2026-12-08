import { useCallback, useEffect, useMemo, useState } from 'react'
import { backfillVocabularyContext } from '../../../services/vocabularyContextBackfill.ts'
import {
  deleteVocabularyEntry,
  listDueFlashcards,
  listVocabulary,
  markVocabularyKnown,
  retireAllFlashcards,
  reviewVocabularyEntry,
  updateVocabularyTranslation,
} from '../../../services/vocabularyStorage.ts'
import { formatDueLabel, isCardDue, readSrsState } from '../../../services/srsService.ts'
import type { FlashcardGrade, VocabularyRecord } from '../../../types/vocabulary.ts'

export function useFlashCards() {
  const [all, setAll] = useState<VocabularyRecord[]>([])
  const [queue, setQueue] = useState<VocabularyRecord[]>([])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [sessionDone, setSessionDone] = useState(0)

  const reload = useCallback(async () => {
    const [rows, due] = await Promise.all([listVocabulary(), listDueFlashcards()])
    setAll(rows)
    setQueue(due)
    setIndex(0)
    setFlipped(false)
    setStatus('ready')
  }, [])

  useEffect(() => {
    let active = true
    reload()
      .then(() => backfillVocabularyContext().catch(() => [] as VocabularyRecord[]))
      .then((updated) => {
        if (!active || updated.length === 0) return
        const merge = (entry: VocabularyRecord) => mergeBackfill(entry, updated)
        setAll((rows) => rows.map(merge))
        setQueue((rows) => rows.map(merge))
      })
      .catch(() => {
        if (!active) return
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [reload])

  const current = queue[index] ?? null

  const active = useMemo(() => all.filter((entry) => !entry.knownAt), [all])

  const stats = useMemo(() => {
    const now = Date.now()
    const dueCount = active.filter((entry) => isCardDue(entry, now)).length
    const learning = active.filter((entry) => (entry.repetitions ?? 0) === 0).length
    const graduated = active.filter((entry) => (entry.repetitions ?? 0) > 0).length
    return { total: active.length, dueCount, learning, graduated, saved: all.length }
  }, [active, all.length])

  async function grade(value: FlashcardGrade) {
    if (!current) return
    const updated = await reviewVocabularyEntry(current.id, value)
    setSessionDone((count) => count + 1)
    setFlipped(false)

    setAll((rows) =>
      rows.map((entry) => (updated && entry.id === updated.id ? updated : entry)),
    )

    setQueue((cards) => {
      const rest = cards.filter((card) => card.id !== current.id)
      if (updated && value === 'again') {
        // Put failed cards near the end of this session.
        return [...rest, updated]
      }
      return rest
    })
    setIndex(0)
  }

  function flip() {
    setFlipped((value) => !value)
  }

  function restartSession() {
    void reload()
    setSessionDone(0)
  }

  async function fixTranslation(id: string, translation: string) {
    const updated = await updateVocabularyTranslation(id, translation)
    if (updated) {
      setAll((rows) => rows.map((entry) => (entry.id === updated.id ? updated : entry)))
      setQueue((cards) => cards.map((card) => (card.id === updated.id ? updated : card)))
    }
  }

  async function knowCard(id: string) {
    const updated = await markVocabularyKnown(id)
    if (!updated) return
    setAll((rows) => rows.map((entry) => (entry.id === updated.id ? updated : entry)))
    setQueue((cards) => cards.filter((card) => card.id !== id))
    setIndex(0)
    setFlipped(false)
  }

  async function clearDeck() {
    await retireAllFlashcards()
    const now = Date.now()
    setAll((rows) => rows.map((entry) => (entry.knownAt ? entry : { ...entry, knownAt: now })))
    setQueue([])
    setIndex(0)
    setFlipped(false)
  }

  async function removeCard(id: string) {
    await deleteVocabularyEntry(id)
    setAll((rows) => rows.filter((entry) => entry.id !== id))
    setQueue((cards) => cards.filter((card) => card.id !== id))
    setIndex(0)
    setFlipped(false)
  }

  return {
    status,
    current,
    flipped,
    flip,
    grade,
    queueLength: queue.length,
    sessionDone,
    stats,
    restartSession,
    fixTranslation,
    knowCard,
    clearDeck,
    removeCard,
    dueLabel: current ? formatDueLabel(readSrsState(current).dueAt) : null,
  }
}

function mergeBackfill(entry: VocabularyRecord, updated: VocabularyRecord[]): VocabularyRecord {
  const next = updated.find((item) => item.id === entry.id)
  if (!next) return entry
  return {
    ...entry,
    context: next.context ?? entry.context,
    contextTranslation: next.contextTranslation ?? entry.contextTranslation,
    sectionIndex: next.sectionIndex ?? entry.sectionIndex,
    startOffset: next.startOffset ?? entry.startOffset,
    length: next.length ?? entry.length,
    contextLookupAt: next.contextLookupAt ?? entry.contextLookupAt,
  }
}

export function flashcardMnemonicHint(translation: string): { mask: string; ideas: string[] } {
  const trimmed = translation.replace(/\s+/g, ' ').trim()
  if (!trimmed) return { mask: '—', ideas: [] }
  const senses = splitMeaningSenses(trimmed)
  return {
    mask: maskPhrase(trimmed),
    ideas: senses.slice(0, 3).map(revealMeaningIdea),
  }
}

function splitMeaningSenses(translation: string): string[] {
  const parts = translation
    .split(/\s*(?:\/|;|\||,|\bou\b)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 1)
  return parts.length > 0 ? parts : [translation]
}

function maskPhrase(text: string): string {
  return text
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 1) return '•'
      if (word.length <= 3) return `${word[0]}•`
      return `${word.slice(0, 2)}${'•'.repeat(Math.min(5, word.length - 2))}`
    })
    .join(' ')
}

function revealMeaningIdea(sense: string): string {
  return sense
    .split(/\s+/)
    .map((word) => {
      const letters = word.replace(/[^\p{L}]/gu, '')
      if (letters.length <= 3) return `${letters[0] ?? ''}…`
      const keep = Math.max(3, Math.ceil(letters.length * 0.45))
      return `${word.slice(0, keep)}…`
    })
    .join(' ')
}
