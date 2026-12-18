import { useEffect, useEffectEvent, type RefObject } from 'react'
import { wordAtPoint } from '../../../utils/text.ts'

const HOVER_MS = 2000
const STILL_PX = 14
const SCROLL_LOCK_MS = 700

/**
 * Samsung S Pen hover: hold the pen still over a word and it translates,
 * without a selection. Dragging or scrolling must not arm the lookup.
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
    let originX = 0
    let originY = 0
    let scrollLock = 0
    const contacts = new Set<number>()

    const clear = () => {
      window.clearTimeout(timer)
      timer = 0
      pending = null
    }

    const moved = (x: number, y: number) => {
      const dx = x - originX
      const dy = y - originY
      return dx * dx + dy * dy > STILL_PX * STILL_PX
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' || event.buttons !== 0 || event.pressure > 0 || contacts.size > 0) {
        clear()
        return
      }
      if (Date.now() < scrollLock) {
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
      if (pending && !moved(event.clientX, event.clientY)) {
        if (pending.word === word) pending = { word, x: event.clientX, y: event.clientY }
        return
      }
      window.clearTimeout(timer)
      originX = event.clientX
      originY = event.clientY
      const point = { word, x: event.clientX, y: event.clientY }
      pending = point
      timer = window.setTimeout(() => {
        if (pending?.word !== point.word || Date.now() < scrollLock) return
        const held = pending
        pending = null
        timer = 0
        publish(held.word, held.x, held.y)
      }, HOVER_MS)
    }

    const onScroll = () => {
      scrollLock = Date.now() + SCROLL_LOCK_MS
      clear()
    }

    const onContactDown = (event: PointerEvent) => {
      if (event.pointerType === 'pen' && event.buttons === 0 && event.pressure === 0) return
      contacts.add(event.pointerId)
      clear()
    }

    const onContactUp = (event: PointerEvent) => {
      contacts.delete(event.pointerId)
    }

    const onCancel = (event: PointerEvent) => {
      contacts.delete(event.pointerId)
      clear()
    }

    const onOut = (event: PointerEvent) => {
      if (event.pointerType !== 'pen' || event.relatedTarget) return
      clear()
    }

    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerdown', onContactDown)
    document.addEventListener('pointerup', onContactUp)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      clear()
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerdown', onContactDown)
      document.removeEventListener('pointerup', onContactUp)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [bodyRef, enabled])
}
