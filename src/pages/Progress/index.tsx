import LocalFireDepartmentRoundedIcon from '@mui/icons-material/LocalFireDepartmentRounded'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import TranslateOutlinedIcon from '@mui/icons-material/TranslateOutlined'
import { Alert, Box, CircularProgress, LinearProgress, Tooltip, Typography } from '@mui/material'
import { useState, type ReactNode } from 'react'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { formatReadingGoal } from '../../types/preferences.ts'
import { MONTHLY_READING_PROTECTIONS, formatReadingDuration, parseDayKey } from '../../types/readingActivity.ts'
import { useReadingStats } from './hooks/useReadingStats.ts'
import type { WeekBar } from './hooks/useReadingStats.ts'

export function ProgressPage() {
  const { preferences } = usePreferences()
  const stats = useReadingStats(preferences.readingGoalMinutes)
  const kindle = preferences.theme === 'kindle'
  const goalMs = preferences.readingGoalMinutes * 60 * 1000
  const todayRatio = goalMs <= 0 ? 0 : Math.min(1, stats.todayMs / goalMs)
  const protectionsLeft = Math.max(0, MONTHLY_READING_PROTECTIONS - stats.protectionsUsed)

  return (
    <Box sx={{ px: 2, pt: 'calc(20px + env(safe-area-inset-top))', pb: 3 }}>
      <Typography
        component="h1"
        sx={{
          mb: 0.5,
          fontFamily: '"Literata Variable", Palatino, serif',
          fontWeight: 650,
          fontSize: '2rem',
          letterSpacing: '-0.03em',
        }}
      >
        Estatísticas
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2.25, lineHeight: 1.55 }}>
        O que você já leu, no seu ritmo.
      </Typography>

      {stats.status === 'loading' && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}
      {stats.status === 'error' && <Alert severity="error">Não foi possível abrir as estatísticas.</Alert>}

      {stats.status === 'ready' && (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Panel>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Hoje
              </Typography>
              <RhythmMark
                days={stats.rhythmDays}
                lit={stats.todayMs > 0}
                kindle={kindle}
                protectionsLeft={protectionsLeft}
              />
            </Box>
            <Typography
              sx={{
                mt: 0.35,
                fontFamily: '"Literata Variable", Palatino, serif',
                fontWeight: 650,
                fontSize: 'clamp(1.7rem, 8vw, 2.35rem)',
                letterSpacing: '-0.03em',
                lineHeight: 1.1,
              }}
            >
              {stats.todayMs > 0 ? formatReadingDuration(stats.todayMs) : 'Ainda sem leitura'}
            </Typography>
            <LinearProgress
              variant="determinate"
              value={todayRatio * 100}
              aria-label={`Leitura de hoje em relação à meta de ${formatReadingGoal(preferences.readingGoalMinutes)}`}
              sx={{
                mt: 2,
                height: 8,
                borderRadius: 99,
                bgcolor: 'action.hover',
                '& .MuiLinearProgress-bar': { borderRadius: 99, bgcolor: 'primary.main' },
              }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              {todayRatio >= 1 ? 'Meta de hoje cumprida' : `Meta de ${formatReadingGoal(preferences.readingGoalMinutes)}`}
            </Typography>
          </Panel>

          <Panel>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1.75 }}>
              <Typography sx={{ fontWeight: 700 }}>Esta semana</Typography>
              <Typography color="text.secondary">{formatReadingDuration(stats.weekMs)}</Typography>
            </Box>
            <WeekBars bars={stats.weekBars} />
          </Panel>

          <Panel>
            <Typography sx={{ fontWeight: 700 }}>Este mês</Typography>
            <Lead value={formatReadingDuration(stats.monthMs)} />
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, mt: 1.75 }}>
              <Tile value={String(stats.monthDays)} label={stats.monthDays === 1 ? 'dia lido' : 'dias lidos'} />
              <Tile
                value={String(stats.monthGoalDays)}
                label={stats.monthGoalDays === 1 ? 'dia na meta' : 'dias na meta'}
              />
            </Box>
          </Panel>

          <Panel>
            <Typography sx={{ fontWeight: 700 }}>No total</Typography>
            <Lead value={formatReadingDuration(stats.totalMs)} />
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, mt: 1.75 }}>
              <Tile value={String(stats.readDayCount)} label={stats.readDayCount === 1 ? 'dia lido' : 'dias lidos'} />
              <Tile
                value={stats.readDayCount > 0 ? formatReadingDuration(stats.averageMs) : '—'}
                label="média por dia"
              />
              <Tile
                value={String(stats.finishedBooks)}
                label={stats.finishedBooks === 1 ? 'livro lido' : 'livros lidos'}
              />
              <Tile value={String(stats.readingBooks)} label="lendo" />
              <Tile
                wide
                value={String(stats.goalDays)}
                label={stats.goalDays === 1 ? 'dia na meta' : 'dias na meta'}
              />
            </Box>
            {stats.longest && (
              <Box sx={{ mt: 1, px: 1.25, py: 1.05, borderRadius: '8px', bgcolor: 'action.hover' }}>
                <Typography variant="body2" color="text.secondary">
                  Dia mais longo
                </Typography>
                <Typography sx={{ fontWeight: 700, lineHeight: 1.35 }}>
                  {formatReadingDuration(stats.longest.totalMs)} ·{' '}
                  {parseDayKey(stats.longest.id).toLocaleDateString('pt-BR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </Typography>
              </Box>
            )}
          </Panel>

          <Panel>
            <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Onde o tempo foi</Typography>
            {stats.topBooks.length === 0 && (
              <Typography color="text.secondary">Quando você ler, os livros aparecem aqui.</Typography>
            )}
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.35 }}>
              {stats.topBooks.map((book) => (
                <BookShare key={book.bookId} title={book.title} ms={book.ms} totalMs={stats.totalMs} />
              ))}
            </Box>
          </Panel>

          <Panel>
            <Typography sx={{ fontWeight: 700 }}>Flashcards</Typography>
            {stats.flashcards.deck === 0 && stats.flashcards.known === 0 ? (
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                Salve palavras no leitor para acompanhar a revisão aqui.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, mt: 1.75 }}>
                <Tile value={String(stats.flashcards.due)} label="para revisar agora" />
                <Tile value={String(stats.flashcards.reviewedToday)} label="revisados hoje" />
                <Tile value={String(stats.flashcards.learning)} label="aprendendo" />
                <Tile value={String(stats.flashcards.reviewing)} label="em revisão" />
                <Tile value={String(stats.flashcards.deck)} label="no baralho" />
                <Tile value={String(stats.flashcards.known)} label="já sei" />
                <Tile wide value={String(stats.flashcards.lapses)} label="vezes que errou" />
              </Box>
            )}
          </Panel>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
            <Panel>
              <TranslateOutlinedIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
              <Typography sx={{ mt: 1, fontWeight: 700, fontSize: '1.35rem', lineHeight: 1.1 }}>
                {stats.savedWords}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {stats.savedWords === 1 ? 'palavra salva' : 'palavras salvas'}
              </Typography>
            </Panel>
            <Panel>
              <MenuBookOutlinedIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
              <Typography sx={{ mt: 1, fontWeight: 700, fontSize: '1.35rem', lineHeight: 1.1 }}>
                {stats.booksInLibrary}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {stats.booksInLibrary === 1 ? 'livro na estante' : 'livros na estante'}
              </Typography>
            </Panel>
          </Box>

        </Box>
      )}
    </Box>
  )
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        px: 1.75,
        py: 1.6,
        borderRadius: '8px',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        minWidth: 0,
      }}
    >
      {children}
    </Box>
  )
}

function Lead({ value }: { value: string }) {
  return (
    <Typography
      sx={{
        mt: 0.6,
        fontFamily: '"Literata Variable", Palatino, serif',
        fontWeight: 650,
        fontSize: 'clamp(1.6rem, 7vw, 2rem)',
        letterSpacing: '-0.03em',
        lineHeight: 1.1,
      }}
    >
      {value}
    </Typography>
  )
}

function Tile({ value, label, wide = false }: { value: string; label: string; wide?: boolean }) {
  return (
    <Box
      sx={{
        px: 1.25,
        py: 1.05,
        borderRadius: '8px',
        bgcolor: 'action.hover',
        minWidth: 0,
        gridColumn: wide ? '1 / -1' : undefined,
      }}
    >
      <Typography sx={{ fontWeight: 750, fontSize: '1.2rem', lineHeight: 1.2 }}>{value}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.2 }}>
        {label}
      </Typography>
    </Box>
  )
}

function RhythmMark({
  days,
  lit,
  kindle,
  protectionsLeft,
}: {
  days: number
  lit: boolean
  kindle: boolean
  protectionsLeft: number
}) {
  return (
    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
      <Box
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.35,
          color: lit ? (kindle ? 'text.primary' : '#e07a3d') : 'text.secondary',
        }}
      >
        <LocalFireDepartmentRoundedIcon
          sx={{
            fontSize: 22,
            color: lit ? (kindle ? '#2a2a2a' : '#e07a3d') : '#9a9a9a',
            opacity: lit ? 1 : 0.38,
          }}
        />
        <Typography component="span" sx={{ fontWeight: 750, fontSize: '1.15rem', lineHeight: 1 }}>
          {days}
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12, mt: 0.35 }}>
        {protectionsLeft === MONTHLY_READING_PROTECTIONS
          ? `${protectionsLeft} proteções no mês`
          : `${protectionsLeft} proteções restantes`}
      </Typography>
    </Box>
  )
}

function WeekBars({ bars }: { bars: WeekBar[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const peak = Math.max(...bars.map((bar) => bar.ms), 1)
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.75, alignItems: 'end' }}>
      {bars.map((bar) => {
        const height = bar.ms > 0 ? Math.max(28, Math.round((bar.ms / peak) * 72)) : 4
        const tip = weekBarTip(bar)
        return (
          <Tooltip
            key={bar.id}
            title={tip}
            open={openId === bar.id}
            onOpen={() => setOpenId(bar.id)}
            onClose={() => setOpenId((current) => (current === bar.id ? null : current))}
            enterTouchDelay={0}
            leaveTouchDelay={2500}
            disableInteractive
          >
            <Box
              component="button"
              type="button"
              aria-label={tip}
              onClick={() => setOpenId(bar.id)}
              sx={{
                appearance: 'none',
                border: 0,
                p: 0,
                width: '100%',
                bgcolor: 'transparent',
                color: 'inherit',
                font: 'inherit',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 0.75,
              }}
            >
              <Box sx={{ height: 72, display: 'flex', alignItems: 'flex-end' }}>
                <Box
                  sx={{
                    width: bar.isToday ? 10 : 8,
                    height,
                    borderRadius: 99,
                    bgcolor: bar.ms > 0 ? 'primary.main' : 'action.selected',
                    opacity: bar.isToday || bar.ms === 0 ? 1 : 0.45,
                  }}
                />
              </Box>
              <Typography
                sx={{
                  fontSize: 11,
                  lineHeight: 1,
                  fontWeight: bar.isToday ? 750 : 500,
                  color: bar.isToday ? 'text.primary' : 'text.secondary',
                }}
              >
                {bar.label}
              </Typography>
            </Box>
          </Tooltip>
        )
      })}
    </Box>
  )
}

function weekBarTip(bar: WeekBar): string {
  const when = parseDayKey(bar.id).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
  const spent = bar.ms > 0 ? formatReadingDuration(bar.ms) : 'sem leitura'
  return `${when} · ${spent}`
}

function BookShare({ title, ms, totalMs }: { title: string; ms: number; totalMs: number }) {
  const share = totalMs > 0 ? Math.max(6, Math.round((ms / totalMs) * 100)) : 0
  return (
    <Box component="li">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, mb: 0.6 }}>
        <Typography noWrap title={title} sx={{ minWidth: 0, fontWeight: 600, lineHeight: 1.35 }}>
          {title}
        </Typography>
        <Typography color="text.secondary" sx={{ flexShrink: 0 }}>
          {formatReadingDuration(ms)}
        </Typography>
      </Box>
      <Box sx={{ height: 6, borderRadius: 99, bgcolor: 'action.hover', overflow: 'hidden' }}>
        <Box sx={{ width: `${share}%`, height: '100%', borderRadius: 99, bgcolor: 'primary.main' }} />
      </Box>
    </Box>
  )
}
