import LocalFireDepartmentRoundedIcon from '@mui/icons-material/LocalFireDepartmentRounded'
import { Box, Button, Popover, Tooltip, Typography, useTheme } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatReadingGoal, readingGoalMinuteOptions } from '../../../types/preferences.ts'
import type { ReadingDayRecord } from '../../../types/readingActivity.ts'
import {
  MONTHLY_READING_PROTECTIONS,
  dayKey,
  formatReadingDuration,
  parseDayKey,
  readingLevel,
  readingShadeLabels,
} from '../../../types/readingActivity.ts'
import { readingRhythm, rescueDay } from '../../../utils/readingRhythm.ts'

const CELL = 11
const GAP = 3

export function ReadingActivity({
  days,
  goalMinutes,
  onGoalMinutes,
  accent,
  monochrome,
  coveredDays,
  onProtect,
}: {
  days: ReadingDayRecord[]
  goalMinutes: number
  onGoalMinutes: (minutes: number) => void
  accent: string
  monochrome: boolean
  coveredDays: string[]
  onProtect: (day: string) => void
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
  const covered = useMemo(() => new Set(coveredDays), [coveredDays])
  const rhythm = readingRhythm(byDay, today, covered)
  const rescue = rescueDay(rhythm)
  const protectionsLeft = Math.max(0, MONTHLY_READING_PROTECTIONS - coveredDays.length)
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
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {counted} {counted === 1 ? 'dia de leitura' : 'dias de leitura'}
        </Typography>
        <ReadingFlame
          days={rhythm.days}
          lit={rhythm.lit}
          accent={accent}
          monochrome={monochrome}
          protectionsLeft={protectionsLeft}
        />
      </Box>
      {rescue && protectionsLeft > 0 && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            mb: 1.5,
            px: 1.25,
            py: 1,
            borderRadius: '8px',
            bgcolor: 'action.hover',
          }}
        >
          <Typography variant="body2" sx={{ lineHeight: 1.4 }}>
            Dois dias úteis ficaram em branco. Dá para manter o fogo ({protectionsLeft} de {MONTHLY_READING_PROTECTIONS} neste mês).
          </Typography>
          <Button size="small" variant="contained" onClick={() => onProtect(rescue)} sx={{ flexShrink: 0 }}>
            Manter
          </Button>
        </Box>
      )}
      {rhythm.lit && rhythm.recentMisses.length === 1 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Um dia útil em branco ainda cabe. O próximo apagaria o fogo, e aí dá para usar uma proteção.
        </Typography>
      )}

      <TodayReading
        ms={todayMs}
        goalMinutes={goalMinutes}
        onGoalMinutes={onGoalMinutes}
        accent={accent}
        dark={dark}
      />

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
                            bgcolor: cellColor(level, accent, dark),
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
                bgcolor: cellColor(level, accent, dark),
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
  accent,
  dark,
}: {
  ms: number
  goalMinutes: number
  onGoalMinutes: (minutes: number) => void
  accent: string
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
            bgcolor: cellColor(reached ? 5 : readingLevel(ms) || 1, accent, dark),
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

function cellColor(level: number, accent: string, dark: boolean): string {
  const base = dark ? '#1c2128' : '#f4f1ea'
  const amount = dark ? [16, 30, 46, 64, 82, 100][level] : [12, 26, 42, 60, 78, 100][level]
  return `color-mix(in srgb, ${accent} ${amount ?? 12}%, ${base})`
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

function ReadingFlame({
  days,
  lit,
  accent,
  monochrome,
  protectionsLeft,
}: {
  days: number
  lit: boolean
  accent: string
  monochrome: boolean
  protectionsLeft: number
}) {
  const hint = lit
    ? `${days} ${days === 1 ? 'dia lido' : 'dias lidos'} neste ritmo. Cada dia de leitura aumenta, inclusive no fim de semana. Sem ler no fim de semana, o fogo continua. Um dia útil em branco também. No segundo, dá para manter com uma proteção (${protectionsLeft} de ${MONTHLY_READING_PROTECTIONS} neste mês).`
    : `O fogo acende no dia em que você lê. Fim de semana sem leitura não apaga. Proteções restantes neste mês: ${protectionsLeft}.`

  return (
    <Tooltip title={hint} enterTouchDelay={0}>
      <Box
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.25,
          color: lit ? accent : 'text.disabled',
          opacity: lit ? 1 : 0.55,
        }}
      >
        <LocalFireDepartmentRoundedIcon
          sx={{ fontSize: 22, color: lit ? (monochrome ? accent : '#e07a3d') : 'inherit' }}
        />
        {lit && days > 0 && (
          <Typography component="span" sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1 }}>
            {days}
          </Typography>
        )}
      </Box>
    </Tooltip>
  )
}

/** Loose rhythm: weekends are optional, and one missed weekday does not put the fire out. */
