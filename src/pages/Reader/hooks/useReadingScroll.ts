import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'
import { readerContentScrollMax, readerScrollRatio } from '../../../utils/readerDom.ts'

export function useReadingScroll(
  sectionKey: string,
  getInitialRatio: () => number,
  onRatio: (ratio: number) => void,
): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null)
  const readInitialRatio = useEffectEvent(getInitialRatio)
  const publishRatio = useEffectEvent(onRatio)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !sectionKey) return
    const ratio = readInitialRatio()
    const apply = () => {
      const space = Math.max(160, element.clientHeight - 120)
      element.style.setProperty('--reader-end-space', `${space}px`)
      const max = readerContentScrollMax(element)
      element.scrollTop = max > 0 ? max * ratio : 0
    }
    apply()
    const frame = requestAnimationFrame(apply)
    const observer = new ResizeObserver(() => {
      const space = Math.max(160, element.clientHeight - 120)
      element.style.setProperty('--reader-end-space', `${space}px`)
    })
    observer.observe(element)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [sectionKey])

  useEffect(() => {
    const element = ref.current
    if (!element || !sectionKey) return
    let timer = 0
    const onScroll = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        publishRatio(readerScrollRatio(element))
      }, 400)
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(timer)
      element.removeEventListener('scroll', onScroll)
    }
  }, [sectionKey])

  return ref
}
