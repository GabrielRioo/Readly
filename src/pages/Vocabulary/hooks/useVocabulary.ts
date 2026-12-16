import { useEffect, useState } from 'react'
import { listBooks } from '../../../services/bookStorage.ts'
import { backfillVocabularyContext } from '../../../services/vocabularyContextBackfill.ts'
import { deleteVocabularyEntry, listVocabulary } from '../../../services/vocabularyStorage.ts'
import type { VocabularyRecord } from '../../../types/vocabulary.ts'

export function useVocabulary() {
  const [entries, setEntries] = useState<VocabularyRecord[]>([])
  const [bookIds, setBookIds] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [query, setQuery] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([listVocabulary(), listBooks()])
      .then(async ([rows, books]) => {
        if (!active) return
        setEntries(rows)
        setBookIds(new Set(books.map((book) => book.id)))
        setStatus('ready')
        let updated: VocabularyRecord[] = []
        try {
          updated = await backfillVocabularyContext()
        } catch {
          return
        }
        if (!active || updated.length === 0) return
        setEntries((current) =>
          current.map((entry) => {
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
          }),
        )
      })
      .catch(() => {
        if (!active) return
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [])

  async function remove(id: string) {
    await deleteVocabularyEntry(id)
    setEntries((current) => current.filter((entry) => entry.id !== id))
  }

  const normalized = query.trim().toLowerCase()
  const visible = normalized
    ? entries.filter((entry) =>
        `${entry.source} ${entry.translation} ${entry.context ?? ''} ${entry.contextTranslation ?? ''} ${entry.bookTitle}`
          .toLowerCase()
          .includes(normalized),
      )
    : entries

  return {
    entries: visible,
    allEntries: entries,
    bookIds,
    status,
    query,
    setQuery,
    remove,
    isEmpty: entries.length === 0,
  }
}
