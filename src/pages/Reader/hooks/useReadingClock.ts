import { useEffect } from 'react'
import { addReadingTime } from '../../../services/readingActivityStorage.ts'

const FLUSH_MS = 15000

/** Counts foreground time spent in the reader toward the daily reading goal. */
export function useReadingClock(bookId: string | undefined, title: string | undefined, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !bookId || !title) return

    let pending = 0
    let last = performance.now()
    let day = new Date()
    let visible = document.visibilityState === 'visible'

    const flush = () => {
      const amount = pending
      pending = 0
      if (amount < 250) return
      void addReadingTime(bookId, title, amount, day)
    }

    const sample = () => {
      const now = performance.now()
      const delta = now - last
      last = now
      if (!visible) return
      const today = new Date()
      if (today.toDateString() !== day.toDateString()) {
        flush()
        day = today
      }
      pending += delta
      if (pending >= FLUSH_MS) flush()
    }

    const onVisibility = () => {
      sample()
      visible = document.visibilityState === 'visible'
      if (!visible) flush()
    }

    const timer = window.setInterval(sample, 1000)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onVisibility)

    return () => {
      sample()
      flush()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onVisibility)
    }
  }, [bookId, enabled, title])
}
