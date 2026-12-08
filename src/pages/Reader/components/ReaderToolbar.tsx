import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ContrastIcon from '@mui/icons-material/Contrast'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import StraightenIcon from '@mui/icons-material/Straighten'
import { Box, IconButton, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { ReaderTheme } from '../../../theme/readerThemes.ts'
import type { ReadingRulerMode } from '../../../types/preferences.ts'

export function ReaderToolbar({
  title,
  theme,
  playing,
  rulerMode,
  onBack,
  onToggleSpeech,
  onTheme,
  onCycleRuler,
  optionsMenu,
}: {
  title: string
  theme: ReaderTheme
  playing: boolean
  rulerMode: ReadingRulerMode
  onBack: () => void
  onToggleSpeech: () => void
  onTheme: () => void
  onCycleRuler: () => void
  optionsMenu?: ReactNode
}) {
  const rulerLabel =
    rulerMode === 'off'
      ? 'Régua desligada. Ativar régua de leitura.'
      : rulerMode === 'bar'
        ? 'Régua em barra. Alternar para foco.'
        : 'Régua em foco. Desligar régua.'

  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.25,
        px: 0.5,
        minWidth: 0,
        maxWidth: '100%',
        overflow: 'hidden',
        pt: 'env(safe-area-inset-top)',
        borderBottom: `1px solid ${theme.muted}33`,
        background: theme.background,
      }}
    >
      <IconButton aria-label="Voltar à biblioteca" onClick={onBack} sx={{ color: theme.text }}>
        <ArrowBackIcon />
      </IconButton>
      <Typography sx={{ flex: 1, fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {title}
      </Typography>
      <IconButton
        aria-label={rulerLabel}
        onClick={onCycleRuler}
        sx={{ color: rulerMode === 'off' ? theme.text : theme.accent }}
      >
        <StraightenIcon />
      </IconButton>
      <IconButton aria-label={playing ? 'Pausar áudio' : 'Ouvir este trecho'} onClick={onToggleSpeech} sx={{ color: theme.accent }}>
        {playing ? <PauseIcon /> : <PlayArrowIcon />}
      </IconButton>
      <IconButton aria-label={`Tema ${theme.label}. Trocar tema de leitura.`} onClick={onTheme} sx={{ color: theme.text }}>
        <ContrastIcon />
      </IconButton>
      {optionsMenu}
    </Box>
  )
}
