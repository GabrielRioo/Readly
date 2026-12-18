import { useEffect, useEffectEvent, type RefObject } from 'react'
import { selectedTextWithin, wordRangeAtPoint } from '../../../utils/text.ts'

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

/**
 * Android drops the word at the end of the line when the selection continues below.
 * `startWord` is the word under the finger when the gesture began.
 */
export function extendSelectionWithStartWord(selection: Range, startWord: Range | null): Range {
  if (!startWord) return selection.cloneRange()
  const result = selection.cloneRange()
  try {
    const wordStartsBefore = boundaryIsBefore(
      startWord.startContainer,
      startWord.startOffset,
      selection.startContainer,
      selection.startOffset,
    )
    if (!wordStartsBefore) return result

    const wordReachesSelection = boundaryIsBefore(
      selection.startContainer,
      selection.startOffset,
      startWord.endContainer,
      startWord.endOffset,
    )
    if (wordReachesSelection) {
      result.setStart(startWord.startContainer, startWord.startOffset)
      return result
    }

    const gap = document.createRange()
    gap.setStart(startWord.endContainer, startWord.endOffset)
    gap.setEnd(selection.startContainer, selection.startOffset)
    if (!gapStaysOnStartLine(gap, startWord)) return result

    const wordTop = firstLineTop(startWord)
    const selectionTop = firstLineTop(selection)
    if (wordTop === null || selectionTop === null || selectionTop <= wordTop + LINE_GAP_PX) return result
    result.setStart(startWord.startContainer, startWord.startOffset)
    return result
  } catch {
    return selection.cloneRange()
  }
}

function boundaryIsBefore(nodeA: Node, offsetA: number, nodeB: Node, offsetB: number): boolean {
  const left = document.createRange()
  left.setStart(nodeA, offsetA)
  left.collapse(true)
  const right = document.createRange()
  right.setStart(nodeB, offsetB)
  right.collapse(true)
  return left.compareBoundaryPoints(Range.START_TO_START, right) < 0
}

function gapStaysOnStartLine(gap: Range, startWord: Range): boolean {
  if (/^[\s\u00a0]*$/.test(gap.toString())) return true
  const wordTop = firstLineTop(startWord)
  if (wordTop === null) return false
  for (const rect of gap.getClientRects()) {
    if (rect.width <= 0 || rect.height <= 0) continue
    if (rect.top > wordTop + LINE_GAP_PX) return false
  }
  return true
}

function rangeText(range: Range | null): string {
  if (!range) return ''
  return range.toString().replace(/\s+/g, ' ').trim()
}

/** The last letters sit under the fingertip, just outside the glyph box. */
function wordRangeAtGestureStart(x: number, y: number, root: HTMLElement): Range | null {
  const direct = wordRangeAtPoint(x, y, root)
  if (direct) return direct
  for (const dx of [-10, -20, -32, 10]) {
    const nearby = wordRangeAtPoint(x + dx, y, root)
    if (nearby) return nearby
  }
  return null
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
    let gestureWord: Range | null = null
    let gestureActive = false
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
          bestRange = extendSelectionWithStartWord(reconcileGestureRange(bestRange, live), gestureWord)
          lastSelectedText = rangeText(bestRange)
        }
      }
      return text
    }

    const finishGesture = () => {
      gestureActive = false
      gestureWord = null
      bestRange = null
      lastSelectedText = ''
    }

    const publishCaptured = (preferred?: string) => {
      const selection = window.getSelection()
      const liveRange =
        selection && selection.rangeCount > 0 && !selection.isCollapsed && root.contains(selection.anchorNode)
          ? selection.getRangeAt(0)
          : null
      const live = preferred || rangeText(liveRange)
      const kept = lastSelectedText
      const base = kept && bestRange && kept.length > live.length ? bestRange : liveRange ?? bestRange
      const chosen = base ? extendSelectionWithStartWord(base, gestureWord) : null
      const text = rangeText(chosen) || live || kept
      const range = chosen ?? undefined
      finishGesture()
      if (!text) return
      onSelection(text, range)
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
        finishGesture()
        clearPublish()
        return
      }

      if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        const continuing = gestureActive && (touchPointers.size > 0 || awaitingTouchRelease || bestRange !== null)
        if (!continuing) {
          finishGesture()
          gestureActive = true
          const word = wordRangeAtGestureStart(event.clientX, event.clientY, root)
          gestureWord = word ? word.cloneRange() : null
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
