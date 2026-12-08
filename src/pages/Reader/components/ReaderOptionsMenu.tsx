import Brightness6OutlinedIcon from '@mui/icons-material/Brightness6Outlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import TranslateOutlinedIcon from '@mui/icons-material/TranslateOutlined'
import {
  Box,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Slider,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import type { PageTranslationMode } from '../../../types/preferences.ts'
import type { ReaderTheme } from '../../../theme/readerThemes.ts'

export function ReaderOptionsMenu({
  theme,
  brightness,
  pageTranslationMode,
  canJumpToStop,
  pageTranslated,
  pageTranslateBusy,
  onBrightness,
  onPageTranslationMode,
  onJumpToReadingStop,
  onTranslatePage,
}: {
  theme: ReaderTheme
  brightness: number
  pageTranslationMode: PageTranslationMode
  canJumpToStop: boolean
  pageTranslated: boolean
  pageTranslateBusy: boolean
  onBrightness: (value: number) => void
  onPageTranslationMode: (mode: PageTranslationMode) => void
  onJumpToReadingStop: () => void
  onTranslatePage: () => void
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const open = Boolean(anchor)

  return (
    <>
      <IconButton
        aria-label="Mais opções de leitura"
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ color: theme.text }}
      >
        <MoreVertIcon />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: { width: 280, maxWidth: '92vw' } } }}
      >
        <Box sx={{ px: 2, pt: 1, pb: 0.5 }}>
          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
            <Brightness6OutlinedIcon fontSize="small" />
            Brilho da tela
          </Typography>
          <Slider
            size="small"
            min={0}
            max={100}
            value={100 - brightness}
            onChange={(_, value) => {
              const next = Array.isArray(value) ? value[0] ?? 0 : value
              onBrightness(100 - next)
            }}
            aria-label="Brilho da tela. Direita aumenta o brilho."
          />
        </Box>
        <Divider />
        <MenuItem
          disabled={!canJumpToStop}
          onClick={() => {
            setAnchor(null)
            onJumpToReadingStop()
          }}
        >
          <ListItemIcon>
            <PlaceOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Ir para onde parei" secondary="Marcador de leitura" />
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null)
            onTranslatePage()
          }}
        >
          <ListItemIcon>
            <TranslateOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary={
              pageTranslated
                ? pageTranslateBusy
                  ? 'Cancelar e voltar ao original'
                  : 'Voltar ao texto original'
                : pageTranslateBusy
                  ? 'Traduzindo página…'
                  : 'Traduzir esta página'
            }
            secondary={pageTranslated ? 'O mesmo botão restaura o inglês' : 'Usa o modo escolhido abaixo'}
          />
        </MenuItem>
        <Divider />
        <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
            <MenuBookOutlinedIcon fontSize="small" />
            Exibição da tradução da página
          </Typography>
          <Box component="select"
            value={pageTranslationMode}
            onChange={(event) => onPageTranslationMode(event.target.value as PageTranslationMode)}
            sx={{ width: '100%', minHeight: 40, borderRadius: 1, px: 1, border: '1px solid', borderColor: 'divider' }}
          >
            <option value="off">Desligada</option>
            <option value="replace">Só português (substitui o texto)</option>
            <option value="inline">Inglês + português abaixo</option>
          </Box>
        </Box>
      </Menu>
    </>
  )
}