import { useCallback, useRef, useState } from 'react'
import { translateLongText, translateToPortuguese } from '../../../services/translationService.ts'
import type { PageTranslationMode } from '../../../types/preferences.ts'
import { extractParagraphTexts, splitIntoSentences } from '../../../utils/readerDom.ts'
import type { TranslatedSentence } from '../components/PageTranslationView.tsx'

export function usePageTranslation() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [paragraphs, setParagraphs] = useState<TranslatedSentence[][]>([])
  const [shownMode, setShownMode] = useState<PageTranslationMode>('off')
  const requestRef = useRef(0)

  const clear = useCallback(() => {
    requestRef.current += 1
    setStatus('idle')
    setError(null)
    setParagraphs([])
    setShownMode('off')
  }, [])

  const translateSection = useCallback(
    async (body: HTMLElement, plainText: string, mode: PageTranslationMode) => {
      if (mode === 'off') {
        clear()
        return
      }
      const requestId = requestRef.current + 1
      requestRef.current = requestId
      setStatus('loading')
      setError(null)
      setShownMode(mode)
      try {
        const sourceParagraphs = extractParagraphTexts(body)
        const units = sourceParagraphs.length > 0 ? sourceParagraphs : [plainText]
        const translated = await translateFormattedParagraphs(units, mode, () => requestRef.current !== requestId)
        if (requestRef.current !== requestId) return
        setParagraphs(translated)
        setStatus('ready')
      } catch (caught: unknown) {
        if (requestRef.current !== requestId) return
        setStatus('error')
        setError(caught instanceof Error ? caught.message : 'Não foi possível traduzir a página.')
      }
    },
    [clear],
  )

  return { status, error, paragraphs, shownMode, translateSection, clear }
}

async function translateFormattedParagraphs(
  sourceParagraphs: string[],
  mode: Exclude<PageTranslationMode, 'off'>,
  cancelled: () => boolean,
): Promise<TranslatedSentence[][]> {
  const result: TranslatedSentence[][] = []
  for (const paragraph of sourceParagraphs) {
    if (cancelled()) return result
    const sentences = mode === 'inline' ? splitIntoSentences(paragraph) : [paragraph]
    const translated: TranslatedSentence[] = []
    for (const sentence of sentences) {
      if (cancelled()) return result
      translated.push({ original: sentence, translation: await translateUnit(sentence) })
    }
    result.push(translated)
  }
  return result
}

async function translateUnit(text: string): Promise<string> {
  if (text.length > 450) return translateLongText(text)
  const result = await translateToPortuguese(text)
  return result.translation
}