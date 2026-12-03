import { useCallback, useEffect, useMemo, useState } from 'react'
import { listDueFlashcards, listVocabulary, reviewVocabularyEntry } from '../../../services/vocabularyStorage.ts'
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
      .catch(() => {
        if (!active) return
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [reload])

  const current = queue[index] ?? null

  const stats = useMemo(() => {
    const now = Date.now()
    const dueCount = all.filter((entry) => isCardDue(entry, now)).length
    const learning = all.filter((entry) => (entry.repetitions ?? 0) === 0).length
    const graduated = all.filter((entry) => (entry.repetitions ?? 0) > 0).length
    return { total: all.length, dueCount, learning, graduated }
  }, [all])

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
    dueLabel: current ? formatDueLabel(readSrsState(current).dueAt) : null,
  }
}
