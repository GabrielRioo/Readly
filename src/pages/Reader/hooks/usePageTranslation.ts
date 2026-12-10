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
        const translated = await translateFormattedParagraphs(units, () => requestRef.current !== requestId)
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

  const replaceSentence = useCallback((paragraphIndex: number, sentenceIndex: number, translation: string) => {
    setParagraphs((current) =>
      current.map((paragraph, index) => {
        if (index !== paragraphIndex) return paragraph
        return paragraph.map((sentence, position) =>
          position === sentenceIndex ? { ...sentence, translation } : sentence,
        )
      }),
    )
  }, [])

  return { status, error, paragraphs, shownMode, translateSection, replaceSentence, clear }
}

async function translateFormattedParagraphs(
  sourceParagraphs: string[],
  cancelled: () => boolean,
): Promise<TranslatedSentence[][]> {
  const sentencesByParagraph = sourceParagraphs.map((paragraph) => splitIntoSentences(paragraph))
  const result: TranslatedSentence[][] = []
  for (let paragraphIndex = 0; paragraphIndex < sentencesByParagraph.length; paragraphIndex += 1) {
    if (cancelled()) return result
    const sentences = sentencesByParagraph[paragraphIndex] ?? []
    const translated: TranslatedSentence[] = []
    for (let sentenceIndex = 0; sentenceIndex < sentences.length; sentenceIndex += 1) {
      if (cancelled()) return result
      const sentence = sentences[sentenceIndex] ?? ''
      const before = sentenceBefore(sentencesByParagraph, paragraphIndex, sentenceIndex)
      const after = sentenceAfter(sentencesByParagraph, paragraphIndex, sentenceIndex)
      translated.push({ original: sentence, translation: await translateUnit(sentence, before, after) })
    }
    result.push(translated)
  }
  return result
}

function sentenceAfter(paragraphs: string[][], paragraphIndex: number, sentenceIndex: number): string | undefined {
  const paragraph = paragraphs[paragraphIndex] ?? []
  const nextInParagraph = paragraph[sentenceIndex + 1]
  if (nextInParagraph) return nextInParagraph
  return paragraphs[paragraphIndex + 1]?.[0]
}

function sentenceBefore(paragraphs: string[][], paragraphIndex: number, sentenceIndex: number): string | undefined {
  const paragraph = paragraphs[paragraphIndex] ?? []
  const previousInParagraph = paragraph[sentenceIndex - 1]
  if (previousInParagraph) return previousInParagraph
  const previousParagraph = paragraphs[paragraphIndex - 1]
  return previousParagraph?.[previousParagraph.length - 1]
}

async function translateUnit(text: string, before?: string, after?: string): Promise<string> {
  if (text.length > 450) return translateLongText(text)
  const result = await translateToPortuguese(text, { before, after })
  return result.translation
}