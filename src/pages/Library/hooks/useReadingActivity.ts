import { useCallback, useEffect, useState } from 'react'
import { coverReadingDay, listReadingDays, listReadingProtections } from '../../../services/readingActivityStorage.ts'
import type { ReadingDayRecord } from '../../../types/readingActivity.ts'

export function useReadingActivity() {
  const [days, setDays] = useState<ReadingDayRecord[]>([])
  const [coveredDays, setCoveredDays] = useState<string[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  const reload = useCallback(async () => {
    const [rows, covered] = await Promise.all([listReadingDays(), listReadingProtections()])
    setDays(rows)
    setCoveredDays(covered)
    setStatus('ready')
  }, [])

  useEffect(() => {
    let active = true
    reload().catch(() => {
      if (!active) return
      setStatus('error')
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [reload])

  async function protect(day: string) {
    await coverReadingDay(day)
    await reload()
  }

  return { days, coveredDays, status, reload, protect }
}
