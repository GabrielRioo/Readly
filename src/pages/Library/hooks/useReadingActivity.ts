import { useCallback, useEffect, useState } from 'react'
import { listReadingDays } from '../../../services/readingActivityStorage.ts'
import type { ReadingDayRecord } from '../../../types/readingActivity.ts'

export function useReadingActivity() {
  const [days, setDays] = useState<ReadingDayRecord[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  const reload = useCallback(async () => {
    const rows = await listReadingDays()
    setDays(rows)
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

  return { days, status, reload }
}
