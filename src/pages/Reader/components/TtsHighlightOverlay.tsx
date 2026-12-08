import { Box } from '@mui/material'
import { useLayoutEffect, useState, type RefObject } from 'react'
import { rectsForTextSpan } from '../../../utils/readerDom.ts'

interface HighlightBox {
  top: number
  left: number
  width: number
  height: number
}

export function TtsHighlightOverlay({
  bodyRef,
  scrollerRef,
  active,
  chunkStart,
  chunkLength,
  spokenStart,
  spokenLength,
  chunkColor,
  spokenColor,
  autoScroll = true,
}: {
  bodyRef: RefObject<HTMLElement | null>
  scrollerRef: RefObject<HTMLElement | null>
  active: boolean
  autoScroll?: boolean
  /** Soft band for the phrase currently being narrated. */
  chunkStart: number
  chunkLength: number
  /** Stronger progressive fill: text already spoken in that phrase. */
  spokenStart: number
  spokenLength: number
  chunkColor: string
  spokenColor: string
}) {
  const [chunkBoxes, setChunkBoxes] = useState<HighlightBox[]>([])
  const [spokenBoxes, setSpokenBoxes] = useState<HighlightBox[]>([])

  useLayoutEffect(() => {
    if (!active) {
      setChunkBoxes([])
      setSpokenBoxes([])
      return
    }

    const body = bodyRef.current
    const scroller = scrollerRef.current
    if (!body || !scroller) {
      setChunkBoxes([])
      setSpokenBoxes([])
      return
    }

    const update = () => {
      const scrollerRect = scroller.getBoundingClientRect()
      const toBoxes = (start: number, length: number) => {
        if (length <= 0) return []
        return rectsForTextSpan(body, start, length).map((rect) => ({
          top: rect.top - scrollerRect.top + scroller.scrollTop,
          left: rect.left - scrollerRect.left + scroller.scrollLeft,
          width: rect.width,
          height: rect.height,
        }))
      }

      const nextChunk = toBoxes(chunkStart, chunkLength)
      const nextSpoken = toBoxes(spokenStart, spokenLength)
      setChunkBoxes(nextChunk)
      setSpokenBoxes(nextSpoken)

      const focus = nextSpoken[nextSpoken.length - 1] ?? nextChunk[0]
      if (focus && autoScroll) {
        const markCenter = focus.top + focus.height / 2
        const viewCenter = scrollerRect.top + scroller.clientHeight * 0.42
        const delta = markCenter - viewCenter
        if (Math.abs(delta) > scroller.clientHeight * 0.22) {
          const target = Math.max(0, scroller.scrollTop + delta)
          scroller.scrollTo({ top: target, behavior: 'smooth' })
        }
      }
    }

    update()
    scroller.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      scroller.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [active, autoScroll, bodyRef, chunkLength, chunkStart, scrollerRef, spokenLength, spokenStart])

  if (!active || (chunkBoxes.length === 0 && spokenBoxes.length === 0)) return null

  return (
    <Box
      aria-hidden
      className="tts-highlight-layer"
      sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3 }}
    >
      {chunkBoxes.map((box, index) => (
        <Box
          key={`chunk-${box.top}-${box.left}-${index}`}
          className="tts-highlight-range"
          sx={{
            position: 'absolute',
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
            borderRadius: '0.15em',
            bgcolor: chunkColor,
          }}
        />
      ))}
      {spokenBoxes.map((box, index) => (
        <Box
          key={`spoken-${box.top}-${box.left}-${index}`}
          className="tts-highlight-word"
          sx={{
            position: 'absolute',
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
            borderRadius: '0.15em',
            bgcolor: spokenColor,
            transition: 'width 50ms linear, height 50ms linear, top 50ms linear, left 50ms linear',
          }}
        />
      ))}
    </Box>
  )
}
