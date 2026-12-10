import { useEffect, useRef, type RefObject } from 'react'

const SLOP = 18
const DOUBLE_MS = 520

/**
 * A double tap in the empty side margins turns the section. A single tap does
 * not: dragging the reading ruler along the margin used to turn the page.
 */
export function usePageTurnEdges(
  scrollerRef: RefObject<HTMLElement | null>,
  sectionKey: string,
  options: {
    blocked: boolean
    canPrev: boolean
    canNext: boolean
    onPrev: () => void
    onNext: () => void
    onArm?: (side: 'prev' | 'next' | null) => void
  },
) {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    let start: { x: number; y: number; blocked: boolean } | null = null
    let lastTap: { side: 'prev' | 'next'; at: number; x: number; y: number } | null = null
    let armTimer = 0

    const arm = (side: 'prev' | 'next' | null) => {
      window.clearTimeout(armTimer)
      optionsRef.current.onArm?.(side)
      if (!side) return
      armTimer = window.setTimeout(() => optionsRef.current.onArm?.(null), DOUBLE_MS)
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      const current = optionsRef.current
      start = {
        x: event.clientX,
        y: event.clientY,
        blocked: current.blocked || overlayIsOpen(),
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      const origin = start
      start = null
      if (!origin || origin.blocked) return
      const current = optionsRef.current
      if (current.blocked || overlayIsOpen()) return
      if (Math.abs(event.clientX - origin.x) > SLOP || Math.abs(event.clientY - origin.y) > SLOP) {
        lastTap = null
        arm(null)
        return
      }
      if (textIsSelected()) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('button, a, input, select, textarea, [role="button"], mark, .reader-html, .reading-ruler-layer')) {
        return
      }

      const column = scroller.querySelector('.reader-html')
      const bounds = (column ?? scroller).getBoundingClientRect()
      const side =
        event.clientX < bounds.left ? 'prev' : event.clientX > bounds.right ? 'next' : null
      if (!side) {
        lastTap = null
        arm(null)
        return
      }
      if (side === 'prev' && !current.canPrev) return
      if (side === 'next' && !current.canNext) return

      const now = performance.now()
      const repeated =
        lastTap &&
        lastTap.side === side &&
        now - lastTap.at < DOUBLE_MS &&
        Math.abs(event.clientX - lastTap.x) < 48 &&
        Math.abs(event.clientY - lastTap.y) < 72
      if (!repeated) {
        lastTap = { side, at: now, x: event.clientX, y: event.clientY }
        arm(side)
        return
      }

      lastTap = null
      arm(null)
      if (side === 'prev') current.onPrev()
      else current.onNext()
    }

    scroller.addEventListener('pointerdown', onPointerDown)
    scroller.addEventListener('pointerup', onPointerUp)
    return () => {
      window.clearTimeout(armTimer)
      scroller.removeEventListener('pointerdown', onPointerDown)
      scroller.removeEventListener('pointerup', onPointerUp)
    }
  }, [scrollerRef, sectionKey])
}

function overlayIsOpen(): boolean {
  return Boolean(document.querySelector('[role="dialog"], [role="menu"], .MuiModal-root'))
}

function textIsSelected(): boolean {
  const selection = window.getSelection()
  return Boolean(selection && !selection.isCollapsed && selection.toString().trim())
}
