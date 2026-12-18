import { useEffect, useEffectEvent, type RefObject } from 'react'
import { selectedTextWithin } from '../../../utils/text.ts'

interface TextGestureHandlers {
  onSelection: (text: string, range?: Range) => void
}

const LINE_GAP_PX = 4

/** The lower line replaced a selection that still started on the line above. */
export function reconcileGestureRange(best: Range | null, next: Range): Range {
  if (!best) return next.cloneRange()

  let nextStartsLater = false
  let nextEndsAfter = false
  try {
    nextStartsLater = best.compareBoundaryPoints(Range.START_TO_START, next) < 0
    nextEndsAfter = best.compareBoundaryPoints(Range.END_TO_END, next) < 0
  } catch {
    return next.cloneRange()
  }

  const bestTop = firstLineTop(best)
  const nextTop = firstLineTop(next)
  const droppedToNextLine = bestTop !== null && nextTop !== null && nextTop > bestTop + LINE_GAP_PX
  if (!nextStartsLater || !droppedToNextLine) return next.cloneRange()

  if (nextEndsAfter) {
    const merged = best.cloneRange()
    merged.setEnd(next.endContainer, next.endOffset)
    return merged
  }

  const previous = best.toString().replace(/\s+/g, ' ').trim()
  const current = next.toString().replace(/\s+/g, ' ').trim()
  if (current && previous.endsWith(current) && current.length < previous.length) return best
  return next.cloneRange()
}

function firstLineTop(range: Range): number | null {
  const rect = range.getClientRects()[0]
  if (!rect || rect.height <= 0) return null
  return rect.top
}

export function useTextGestures(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  handlers: TextGestureHandlers,
) {
  const onSelection = useEffectEvent(handlers.onSelection)

  useEffect(() => {
    const root = rootRef.current
    if (!root || !enabled) return

    let mouseDown = false
    let awaitingTouchRelease = false
    let lastSelectedText = ''
    let bestRange: Range | null = null
    let publishTimer = 0
    const touchPointers = new Set<number>()

    const clearPublish = () => window.clearTimeout(publishTimer)

    const eventInRoot = (target: EventTarget | null) =>
      target instanceof Node && root.contains(target)

    const rememberSelection = () => {
      const selection = window.getSelection()
      const text = selectedTextWithin(root)
      if (text && selection && selection.rangeCount > 0 && !selection.isCollapsed) {
        const live = selection.getRangeAt(0)
        if (root.contains(live.commonAncestorContainer)) {
          bestRange = reconcileGestureRange(bestRange, live)
          lastSelectedText = bestRange.toString().replace(/\s+/g, ' ').trim()
        }
      }
      return text
    }

    const publishCaptured = (preferred?: string) => {
      const live = preferred || selectedTextWithin(root)
      const kept = lastSelectedText
      const keptRange = bestRange
      const useKept = Boolean(kept && keptRange && kept.length > live.length)
      const text = useKept ? kept : live || kept
      lastSelectedText = ''
      bestRange = null
      if (!text) return
      onSelection(text, useKept ? keptRange ?? undefined : undefined)
    }

    const publishAfterRelease = () => {
      mouseDown = false
      awaitingTouchRelease = false
      touchPointers.clear()
      clearPublish()

      // Mobile browsers often finalize the selection slightly after lift.
      const immediate = rememberSelection()
      publishTimer = window.setTimeout(() => {
        publishCaptured(immediate || undefined)
      }, 80)
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        if (!eventInRoot(event.target)) return
        mouseDown = true
        bestRange = null
        lastSelectedText = ''
        clearPublish()
        return
      }

      if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        if (touchPointers.size === 0) {
          bestRange = null
          lastSelectedText = ''
        }
        touchPointers.add(event.pointerId)
        awaitingTouchRelease = false
        clearPublish()
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        if (!mouseDown) return
        publishAfterRelease()
        return
      }

      if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        touchPointers.delete(event.pointerId)
        if (touchPointers.size === 0 || awaitingTouchRelease) {
          publishAfterRelease()
        }
      }
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return
      touchPointers.delete(event.pointerId)
      // Long-press selection cancels the pointer while the finger may still be down.
      awaitingTouchRelease = true
      clearPublish()
      rememberSelection()
    }

    const onTouchStart = () => {
      awaitingTouchRelease = false
      clearPublish()
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return
      publishAfterRelease()
    }

    const onMouseUp = () => {
      if (!awaitingTouchRelease && !mouseDown) return
      publishAfterRelease()
    }

    const onSelectionChange = () => {
      rememberSelection()

      if (mouseDown || touchPointers.size > 0) {
        clearPublish()
        return
      }

      if (awaitingTouchRelease) {
        // Finger may still be down after touchcancel; keep waiting for a real release
        // event, but if the browser never sends one, fall back after the selection settles.
        clearPublish()
        publishTimer = window.setTimeout(() => {
          if (mouseDown || touchPointers.size > 0) return
          publishAfterRelease()
        }, 900)
        return
      }

      // Keyboard selection path.
      clearPublish()
      publishTimer = window.setTimeout(() => {
        if (mouseDown || touchPointers.size > 0 || awaitingTouchRelease) return
        publishCaptured()
      }, 250)
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', onPointerCancel, true)
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true })
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true })
    document.addEventListener('mouseup', onMouseUp, true)
    document.addEventListener('selectionchange', onSelectionChange)

    return () => {
      clearPublish()
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', onPointerCancel, true)
      document.removeEventListener('touchstart', onTouchStart, true)
      document.removeEventListener('touchend', onTouchEnd, true)
      document.removeEventListener('mouseup', onMouseUp, true)
      document.removeEventListener('selectionchange', onSelectionChange)
    }
  }, [enabled, rootRef])
}
