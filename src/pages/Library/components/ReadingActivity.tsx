import { Box, Popover, Tooltip, Typography, useTheme } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatReadingGoal, readingGoalMinuteOptions } from '../../../types/preferences.ts'
import type { ReadingDayRecord } from '../../../types/readingActivity.ts'
import {
  dayKey,
  formatReadingDuration,
  parseDayKey,
  readingLevel,
  readingShadeLabels,
} from '../../../types/readingActivity.ts'

const CELL = 11
const GAP = 3

export function ReadingActivity({
  days,
  goalMinutes,
  onGoalMinutes,
  ink = false,
}: {
  days: ReadingDayRecord[]
  goalMinutes: number
  onGoalMinutes: (minutes: number) => void
  ink?: boolean
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const byDay = useMemo(() => new Map(days.map((day) => [day.id, day])), [days])
  const theme = useTheme()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const today = startOfDay(new Date())
  const todayStamp = today.getTime()
  const weeks = useMemo(() => buildWeeks(new Date(todayStamp)), [todayStamp])
  const counted = days.filter((day) => day.totalMs > 0).length
  const streak = currentStreak(byDay, today)
  const best = bestStreak(days)
  const todayRecord = byDay.get(dayKey(today))
  const todayMs = todayRecord?.totalMs ?? 0
  const selected = selectedKey ? byDay.get(selectedKey) : undefined
  const selectedDate = selectedKey ? parseDayKey(selectedKey) : null
  const dark = theme.palette.mode === 'dark'

  useEffect(() => {
    const node = scrollerRef.current
    if (!node) return
    node.scrollLeft = node.scrollWidth
  }, [weeks.length])

  return (
    <Box
      sx={{
        mt: 3.5,
        p: { xs: 1.5, sm: 2 },
        borderRadius: '8px',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, alignItems: 'baseline', mb: 0.5 }}>
        <Typography sx={{ fontWeight: 700, letterSpacing: '-0.02em' }}>Dias de leitura</Typography>
        <Typography variant="body2" color="text.secondary">
          último ano
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {counted} {counted === 1 ? 'dia de leitura' : 'dias de leitura'}
        {streak > 0 ? ` · sequência de ${streak}` : ''}
        {best > streak ? ` · recorde ${best}` : ''}
      </Typography>

      <TodayReading ms={todayMs} goalMinutes={goalMinutes} onGoalMinutes={onGoalMinutes} ink={ink} dark={dark} />

      <Box ref={scrollerRef} sx={{ overflowX: 'auto', pb: 0.5 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 0.75, minWidth: weeks.length * (CELL + GAP) + 28 }}>
          <WeekdayLabels />
          <Box>
            <MonthLabels weeks={weeks} />
            <Box sx={{ display: 'flex', gap: `${GAP}px` }}>
              {weeks.map((week) => (
                <Box key={dayKey(week[0]!)} sx={{ display: 'grid', gap: `${GAP}px` }}>
                  {week.map((date) => {
                    const key = dayKey(date)
                    const future = date > today
                    const record = byDay.get(key)
                    const ms = record?.totalMs ?? 0
                    const level = future ? 0 : readingLevel(ms)
                    const label = future ? '' : describeDay(date, ms, level)
                    return (
                      <Tooltip key={key} title={label} enterDelay={300} enterTouchDelay={500} disableInteractive>
                        <Box
                          component="button"
                          type="button"
                          disabled={future}
                          aria-label={label || undefined}
                          onClick={(event) => {
                            setAnchor(event.currentTarget)
                            setSelectedKey(key)
                          }}
                          sx={{
                            width: CELL,
                            height: CELL,
                            p: 0,
                            border: 0,
                            borderRadius: '2px',
                            bgcolor: cellColor(level, ink, dark),
                            cursor: future ? 'default' : 'pointer',
                            opacity: future ? 0.35 : 1,
                          }}
                        />
                      </Tooltip>
                    )
                  })}
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1.25, justifyContent: 'flex-end' }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, mr: 0.5 }}>
          Menos
        </Typography>
        {([0, 1, 2, 3, 4, 5] as const).map((level) => (
          <Tooltip key={level} title={readingShadeLabels[level]} enterTouchDelay={0} disableInteractive>
            <Box
              component="button"
              type="button"
              aria-label={readingShadeLabels[level]}
              sx={{
                width: CELL,
                height: CELL,
                p: 0,
                border: 0,
                borderRadius: '2px',
                bgcolor: cellColor(level, ink, dark),
                cursor: 'help',
              }}
            />
          </Tooltip>
        ))}
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, ml: 0.5 }}>
          Mais
        </Typography>
      </Box>

      <Popover
        open={Boolean(anchor && selectedKey)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ px: 2, py: 1.5, maxWidth: 280 }}>
          <Typography sx={{ fontWeight: 700, mb: 0.5 }}>
            {selectedDate
              ? selectedDate.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
              : ''}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {selected && selected.totalMs > 0
              ? formatReadingDuration(selected.totalMs)
              : 'Nenhuma leitura neste dia.'}
          </Typography>
          {selected && selected.books.length > 0 && (
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              {selected.books.map((book) => (
                <Typography key={book.bookId} component="li" variant="body2" sx={{ mb: 0.35 }}>
                  {book.title} · {formatReadingDuration(book.ms)}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      </Popover>
    </Box>
  )
}

function TodayReading({
  ms,
  goalMinutes,
  onGoalMinutes,
  ink,
  dark,
}: {
  ms: number
  goalMinutes: number
  onGoalMinutes: (minutes: number) => void
  ink: boolean
  dark: boolean
}) {
  const goalMs = goalMinutes * 60 * 1000
  const ratio = Math.min(1, goalMs <= 0 ? 0 : ms / goalMs)
  const reached = ms >= goalMs && goalMs > 0
  return (
    <Box sx={{ mb: 1.75 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.5 }}>
        <Typography variant="body2">
          Hoje: {ms < 1000 ? '0 min' : formatReadingDuration(ms)}
          {reached ? ' · meta cumprida' : ''}
        </Typography>
        <Box
          component="label"
          sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 13, color: 'text.secondary' }}
        >
          Meta
          <Box
            component="select"
            aria-label="Meta diária de leitura"
            value={goalMinutes}
            onChange={(event) => onGoalMinutes(Number(event.target.value))}
            sx={{
              minHeight: 32,
              borderRadius: '6px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'transparent',
              color: 'text.primary',
              px: 1,
              font: 'inherit',
            }}
          >
            {readingGoalMinuteOptions.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatReadingGoal(minutes)}
              </option>
            ))}
          </Box>
        </Box>
      </Box>
      <Box sx={{ height: 6, borderRadius: '3px', bgcolor: 'action.hover', overflow: 'hidden' }}>
        <Box
          sx={{
            width: `${ratio * 100}%`,
            height: '100%',
            bgcolor: cellColor(reached ? 5 : readingLevel(ms) || 1, ink, dark),
            transition: 'width 200ms ease',
          }}
        />
      </Box>
    </Box>
  )
}

function WeekdayLabels() {
  const labels = ['Seg', '', 'Qua', '', 'Sex', '', '']
  return (
    <Box sx={{ display: 'grid', gap: `${GAP}px`, pt: '16px' }}>
      {labels.map((label, index) => (
        <Typography
          key={index}
          variant="body2"
          color="text.secondary"
          sx={{ height: CELL, fontSize: 10, lineHeight: `${CELL}px` }}
        >
          {label}
        </Typography>
      ))}
    </Box>
  )
}

function MonthLabels({ weeks }: { weeks: Date[][] }) {
  return (
    <Box sx={{ display: 'flex', gap: `${GAP}px`, height: 16, mb: 0.25 }}>
      {weeks.map((week) => {
        const firstOfMonth = week.find((date) => date.getDate() === 1)
        const labelDate = firstOfMonth ?? week[0]!
        return (
          <Typography
            key={dayKey(labelDate)}
            variant="body2"
            color="text.secondary"
            sx={{ width: CELL, fontSize: 10, lineHeight: '16px', overflow: 'visible', whiteSpace: 'nowrap' }}
          >
            {firstOfMonth ? firstOfMonth.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : ''}
          </Typography>
        )
      })}
    </Box>
  )
}

function cellColor(level: number, ink: boolean, dark: boolean): string {
  if (ink) {
    const scale = ['#e6e2d8', '#d5d0c4', '#b7b2a6', '#8d887c', '#645f56', '#3d3a34']
    return scale[level] ?? scale[0]!
  }
  if (dark) {
    const scale = ['#2a312e', '#3d4a44', '#4f6b5c', '#3d7a60', '#2f6a52', '#8fbfa4']
    return scale[level] ?? scale[0]!
  }
  const scale = ['#e6eeea', '#d5e4dc', '#b7d4c4', '#6fa88c', '#3d7a60', '#1f4d3a']
  return scale[level] ?? scale[0]!
}

function describeDay(date: Date, ms: number, level: number): string {
  const label = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
  if (ms <= 0) return `${label} · sem leitura`
  return `${label} · ${formatReadingDuration(ms)} · ${readingShadeLabels[level]}`
}

function buildWeeks(today: Date): Date[][] {
  const end = startOfDay(today)
  const first = new Date(end)
  first.setDate(end.getDate() - 364)
  const mondayOffset = (first.getDay() + 6) % 7
  first.setDate(first.getDate() - mondayOffset)

  const weeks: Date[][] = []
  const cursor = new Date(first)
  while (cursor <= end) {
    const week: Date[] = []
    for (let index = 0; index < 7; index += 1) {
      week.push(new Date(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    weeks.push(week)
  }
  return weeks
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function currentStreak(byDay: Map<string, ReadingDayRecord>, today: Date): number {
  const cursor = startOfDay(today)
  if ((byDay.get(dayKey(cursor))?.totalMs ?? 0) <= 0) {
    cursor.setDate(cursor.getDate() - 1)
  }
  let streak = 0
  while ((byDay.get(dayKey(cursor))?.totalMs ?? 0) > 0) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

function bestStreak(days: ReadingDayRecord[]): number {
  const keys = new Set(days.filter((day) => day.totalMs > 0).map((day) => day.id))
  if (keys.size === 0) return 0
  const sorted = [...keys].sort()
  let best = 1
  let run = 1
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = parseDayKey(sorted[index - 1]!)
    const current = parseDayKey(sorted[index]!)
    const diff = Math.round((current.getTime() - previous.getTime()) / 86400000)
    run = diff === 1 ? run + 1 : 1
    if (run > best) best = run
  }
  return best
}
