import { useEffect, useEffectEvent, type RefObject } from 'react'
import type { ReadingRulerMode } from '../../../types/preferences.ts'
import { isPointOverReaderText } from '../../../utils/readerDom.ts'

export function useRulerMarginScroll(
  scrollerRef: RefObject<HTMLElement | null>,
  bodyRef: RefObject<HTMLElement | null>,
  rulerMode: ReadingRulerMode,
  rulerTop: number,
  onRulerTop: (top: number) => void,
  clampTop: (value: number) => number,
  /** True once the reader column is on screen. Leaving and reopening the book mounts it again. */
  active: boolean,
) {
  const publishTop = useEffectEvent(onRulerTop)
  const clamp = useEffectEvent(clampTop)
  const readTop = useEffectEvent(() => rulerTop)

  useEffect(() => {
    if (rulerMode === 'off' || !active) return
    const scroller = scrollerRef.current
    if (!scroller) return

    const shouldDriveRuler = (clientX: number) => {
      const body = bodyRef.current
      if (!body) return false
      return !isPointOverReaderText(body, clientX)
    }

    const onWheel = (event: WheelEvent) => {
      if (!shouldDriveRuler(event.clientX)) return
      event.preventDefault()
      const next = clamp(readTop() + event.deltaY)
      publishTop(next)
    }

    let lastTouchY = 0
    let drivingRuler = false

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      drivingRuler = shouldDriveRuler(touch.clientX)
      lastTouchY = touch.clientY
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!drivingRuler) return
      const touch = event.touches[0]
      if (!touch) return
      event.preventDefault()
      const delta = touch.clientY - lastTouchY
      lastTouchY = touch.clientY
      publishTop(clamp(readTop() + delta))
    }

    let drivingPointer = false
    let lastPointerY = 0

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      if (!shouldDriveRuler(event.clientX)) return
      drivingPointer = true
      lastPointerY = event.clientY
      scroller.setPointerCapture?.(event.pointerId)
      event.preventDefault()
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!drivingPointer || event.pointerType !== 'mouse') return
      event.preventDefault()
      const delta = event.clientY - lastPointerY
      lastPointerY = event.clientY
      publishTop(clamp(readTop() + delta))
    }

    const onPointerUp = (event: PointerEvent) => {
      if (!drivingPointer) return
      drivingPointer = false
      if (scroller.hasPointerCapture?.(event.pointerId)) scroller.releasePointerCapture(event.pointerId)
    }

    scroller.addEventListener('wheel', onWheel, { passive: false })
    scroller.addEventListener('touchstart', onTouchStart, { passive: true })
    scroller.addEventListener('touchmove', onTouchMove, { passive: false })
    scroller.addEventListener('pointerdown', onPointerDown)
    scroller.addEventListener('pointermove', onPointerMove)
    scroller.addEventListener('pointerup', onPointerUp)
    scroller.addEventListener('pointercancel', onPointerUp)

    return () => {
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('touchstart', onTouchStart)
      scroller.removeEventListener('touchmove', onTouchMove)
      scroller.removeEventListener('pointerdown', onPointerDown)
      scroller.removeEventListener('pointermove', onPointerMove)
      scroller.removeEventListener('pointerup', onPointerUp)
      scroller.removeEventListener('pointercancel', onPointerUp)
    }
  }, [active, bodyRef, rulerMode, scrollerRef])
}