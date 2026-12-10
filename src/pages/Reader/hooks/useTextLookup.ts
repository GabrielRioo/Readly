import { useEffect, useState } from 'react'
import { shouldUseSentenceContext, translateToPortuguese } from '../../../services/translationService.ts'
import type { VocabularyRecord } from '../../../types/vocabulary.ts'
import { errorMessage } from '../../../utils/text.ts'

export interface LookupRequest {
  text: string
  origin: 'selection' | 'vocabulary'
  entryId?: string
  context?: string
  before?: string
  after?: string
}

export function useTextLookup() {
  const [request, setRequest] = useState<LookupRequest | null>(null)
  const [translation, setTranslation] = useState<string | null>(null)
  const [meanings, setMeanings] = useState<string[]>([])
  const [sentenceTranslation, setSentenceTranslation] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [entryId, setEntryId] = useState<string | null>(null)

  useEffect(() => {
    if (!request) return
    // Vocabulary opens still translate when we have sentence context to restore.
    if (request.origin === 'vocabulary' && !request.context && !request.before && !request.after) return

    let active = true
    translateToPortuguese(request.text, {
      context: request.context,
      before: request.before,
      after: request.after,
    })
      .then((value) => {
        if (!active) return
        if (request.origin !== 'vocabulary') {
          setTranslation(value.translation)
          setSentenceTranslation(value.sentenceTranslation ?? null)
        } else if (value.sentenceTranslation) {
          setSentenceTranslation(value.sentenceTranslation)
        }
        setMeanings(value.meanings)
        setStatus('ready')
      })
      .catch((caught: unknown) => {
        if (!active) return
        setError(errorMessage(caught, 'Não foi possível traduzir.'))
        setStatus('error')
      })

    return () => {
      active = false
    }
  }, [request])

  function lookup(
    text: string,
    options?: {
      saved?: boolean
      entryId?: string | null
      context?: string | null
      before?: string | null
      after?: string | null
    },
  ) {
    const normalized = text.replace(/\s+/g, ' ').trim()
    if (!normalized) return
    const context = options?.context?.replace(/\s+/g, ' ').trim() || undefined
    const before = options?.before?.replace(/\s+/g, ' ').trim() || undefined
    const after = options?.after?.replace(/\s+/g, ' ').trim() || undefined
    if (
      request?.text === normalized &&
      request.origin === 'selection' &&
      request.context === context &&
      request.before === before &&
      request.after === after &&
      status !== 'error' &&
      Boolean(options?.saved) === saved &&
      (options?.entryId ?? null) === entryId
    ) {
      return
    }
    setRequest({
      text: normalized,
      origin: 'selection',
      entryId: options?.entryId ?? undefined,
      context,
      before,
      after,
    })
    setStatus('loading')
    setTranslation(null)
    setMeanings([])
    setSentenceTranslation(null)
    setError(null)
    setSaved(Boolean(options?.saved))
    setEntryId(options?.entryId ?? null)
  }

  function openSaved(
    entry: VocabularyRecord,
    options?: { context?: string | null; before?: string | null; after?: string | null },
  ) {
    const context =
      options?.context?.replace(/\s+/g, ' ').trim() ||
      entry.context?.replace(/\s+/g, ' ').trim() ||
      undefined
    const before = options?.before?.replace(/\s+/g, ' ').trim() || undefined
    const after =
      options?.after?.replace(/\s+/g, ' ').trim() || entry.contextAfter?.replace(/\s+/g, ' ').trim() || undefined
    const useContext = Boolean(context && shouldUseSentenceContext(entry.source))

    setRequest({
      text: entry.source,
      origin: 'vocabulary',
      entryId: entry.id,
      context: useContext ? context : undefined,
      before,
      after,
    })
    setTranslation(entry.translation)
    setMeanings([])
    setSentenceTranslation(entry.contextTranslation ?? null)
    setError(null)
    setSaved(true)
    setEntryId(entry.id)

    if (useContext || before || after) {
      // Keep the saved translation visible while refreshing the sentence around it.
      setStatus('loading')
    } else {
      setStatus('ready')
    }
  }

  function clear() {
    setRequest(null)
    setTranslation(null)
    setMeanings([])
    setSentenceTranslation(null)
    setError(null)
    setStatus('idle')
    setSaved(false)
    setEntryId(null)
    window.getSelection()?.removeAllRanges()
  }

  return {
    request,
    translation,
    meanings,
    sentenceTranslation,
    status,
    error,
    saved,
    entryId,
    markSaved: (id?: string) => {
      setSaved(true)
      if (id) setEntryId(id)
    },
    markUnsaved: () => {
      setSaved(false)
      setEntryId(null)
    },
    replaceTranslation: (translation: string) => {
      setTranslation(translation)
    },
    replaceSentence: (sentence: string) => {
      setSentenceTranslation(sentence)
    },
    lookup,
    openSaved,
    clear,
  }
}
