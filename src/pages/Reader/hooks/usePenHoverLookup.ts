import { useEffect, useEffectEvent, type RefObject } from 'react'
import { wordAtPoint } from '../../../utils/text.ts'

const HOVER_MS = 2000

/**
 * Samsung S Pen hover: hold the pen still over a word and it translates,
 * without a selection. A passing stroke does not.
 */
export function usePenHoverLookup(
  bodyRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onWord: (word: string, x: number, y: number) => void,
) {
  const publish = useEffectEvent(onWord)

  useEffect(() => {
    if (!enabled) return

    let timer = 0
    let pending: { word: string; x: number; y: number } | null = null

    const clear = () => {
      window.clearTimeout(timer)
      timer = 0
      pending = null
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' || event.buttons !== 0) {
        clear()
        return
      }
      const body = bodyRef.current
      if (!body) return
      const word = wordAtPoint(event.clientX, event.clientY, body)
      if (!word) {
        clear()
        return
      }
      if (pending?.word === word) {
        pending = { word, x: event.clientX, y: event.clientY }
        return
      }
      window.clearTimeout(timer)
      const point = { word, x: event.clientX, y: event.clientY }
      pending = point
      timer = window.setTimeout(() => {
        if (pending?.word !== point.word) return
        const held = pending
        pending = null
        timer = 0
        publish(held.word, held.x, held.y)
      }, HOVER_MS)
    }

    const onOut = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' || event.relatedTarget) return
      clear()
    }

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerdown', clear)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('pointercancel', clear)
    return () => {
      clear()
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerdown', clear)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('pointercancel', clear)
    }
  }, [bodyRef, enabled])
}
