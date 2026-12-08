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
) {
  const publishTop = useEffectEvent(onRulerTop)
  const clamp = useEffectEvent(clampTop)
  const readTop = useEffectEvent(() => rulerTop)

  useEffect(() => {
    if (rulerMode === 'off') return
    const scroller = scrollerRef.current
    const body = bodyRef.current
    if (!scroller || !body) return

    const shouldDriveRuler = (clientX: number) => !isPointOverReaderText(body, clientX)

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

    scroller.addEventListener('wheel', onWheel, { passive: false })
    scroller.addEventListener('touchstart', onTouchStart, { passive: true })
    scroller.addEventListener('touchmove', onTouchMove, { passive: false })

    return () => {
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('touchstart', onTouchStart)
      scroller.removeEventListener('touchmove', onTouchMove)
    }
  }, [bodyRef, rulerMode, scrollerRef])
}