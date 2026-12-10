import { useEffect, useState, type RefObject } from 'react'
import { selectedTextWithin } from '../../../utils/text.ts'

export interface SelectionPreviewState {
  text: string
  x: number
  y: number
}

/** Live text of a touch selection, anchored above the finger that is hiding it. */
export function useTouchSelectionPreview(rootRef: RefObject<HTMLElement | null>, enabled: boolean) {
  const [preview, setPreview] = useState<SelectionPreviewState | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || !enabled) return

    let touchActive = false
    let point = { x: 0, y: 0 }

    const hide = () => setPreview(null)

    const show = () => {
      if (!touchActive) {
        hide()
        return
      }
      const text = selectedTextWithin(root)
      if (!text) {
        hide()
        return
      }
      setPreview({ text, x: point.x, y: point.y })
    }

    const rememberPoint = (x: number, y: number) => {
      point = { x, y }
      show()
    }

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      touchActive = true
      point = { x: touch.clientX, y: touch.clientY }
    }

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      rememberPoint(touch.clientX, touch.clientY)
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return
      touchActive = false
      hide()
    }

    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true })
    document.addEventListener('touchmove', onTouchMove, { passive: true, capture: true })
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true })
    document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true })
    document.addEventListener('selectionchange', show)

    return () => {
      document.removeEventListener('touchstart', onTouchStart, true)
      document.removeEventListener('touchmove', onTouchMove, true)
      document.removeEventListener('touchend', onTouchEnd, true)
      document.removeEventListener('touchcancel', onTouchEnd, true)
      document.removeEventListener('selectionchange', show)
    }
  }, [enabled, rootRef])

  return preview
}
