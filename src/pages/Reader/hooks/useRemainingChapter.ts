import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

const DEFAULT_WPM = 180
const MIN_WPM = 70
const MAX_WPM = 420

/** Rough time left in the current section, from words still below the fold. */
export function useRemainingChapter(scrollerRef: RefObject<HTMLElement | null>, text: string) {
  const [label, setLabel] = useState<string | null>(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const words = countWords(text)
    let wpm = DEFAULT_WPM
    let lastRatio = scrollRatio(scroller)
    let lastAt = performance.now()
    let shown = ''

    const publish = () => {
      const ratio = scrollRatio(scroller)
      const now = performance.now()
      const elapsed = now - lastAt
      const advancedWords = (ratio - lastRatio) * words
      if (advancedWords > 12 && elapsed > 700 && elapsed < 20_000) {
        const sample = (advancedWords / elapsed) * 60_000
        if (sample >= MIN_WPM && sample <= MAX_WPM) wpm = wpm * 0.65 + sample * 0.35
      }
      if (ratio >= lastRatio) {
        lastRatio = ratio
        lastAt = now
      }
      const next = remainingLabel(words, ratio, wpm)
      if (next === shown) return
      shown = next ?? ''
      setLabel(next)
    }

    publish()
    scroller.addEventListener('scroll', publish, { passive: true })
    return () => scroller.removeEventListener('scroll', publish)
  }, [scrollerRef, text])

  return label
}

function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

function scrollRatio(scroller: HTMLElement): number {
  const max = scroller.scrollHeight - scroller.clientHeight
  if (max <= 0) return 1
  return Math.min(1, Math.max(0, scroller.scrollTop / max))
}

function remainingLabel(words: number, ratio: number, wpm: number): string | null {
  if (words < 40 || wpm <= 0) return null
  const remainingWords = words * (1 - Math.min(1, Math.max(0, ratio)))
  if (remainingWords < 20) return null
  const minutes = remainingWords / wpm
  if (minutes < 1) return '< 1 min'
  return `${Math.round(minutes)} min`
}
