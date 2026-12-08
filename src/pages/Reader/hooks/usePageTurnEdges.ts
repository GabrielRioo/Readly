import { useEffect, useRef, type RefObject } from 'react'

const SLOP = 12

/**
 * Taps in the empty side margins turn the section. Scrolls, text, popups and
 * menus do not: a tap that closes a popup is ignored for turning.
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
  },
) {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    let start: { x: number; y: number; blocked: boolean } | null = null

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
      if (Math.abs(event.clientX - origin.x) > SLOP || Math.abs(event.clientY - origin.y) > SLOP) return
      if (textIsSelected()) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('button, a, input, select, textarea, [role="button"], mark, .reader-html')) return

      const column = scroller.querySelector('.reader-html')
      const bounds = (column ?? scroller).getBoundingClientRect()
      if (event.clientX < bounds.left && current.canPrev) current.onPrev()
      else if (event.clientX > bounds.right && current.canNext) current.onNext()
    }

    scroller.addEventListener('pointerdown', onPointerDown)
    scroller.addEventListener('pointerup', onPointerUp)
    return () => {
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
