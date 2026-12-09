import BookmarkIcon from '@mui/icons-material/Bookmark'
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder'
import CloseIcon from '@mui/icons-material/Close'
import { Box, Button, CircularProgress, IconButton, Typography } from '@mui/material'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReaderTheme } from '../../../theme/readerThemes.ts'
import type { TranslationPlacement } from '../../../types/preferences.ts'

const POPUP_WIDTH = 340
const POPUP_GAP = 10
const POPUP_MARGIN = 12

export function TranslationSheet({
  theme,
  translation,
  meanings,
  sentenceTranslation,
  status,
  error,
  saved,
  bookmarked,
  placement,
  anchorRect,
  onClose,
  onSave,
  onSpeak,
  onBookmark,
  onRecheck,
}: {
  theme: ReaderTheme
  translation: string | null
  meanings: string[]
  sentenceTranslation: string | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  saved: boolean
  bookmarked: boolean
  placement: TranslationPlacement
  anchorRect: DOMRect | null
  onClose: () => void
  onSave: () => void
  onSpeak: () => void
  onBookmark: () => void
  onRecheck: () => void
}) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const isWordContext = Boolean(sentenceTranslation)
  const [popupPos, setPopupPos] = useState({ top: 72, left: POPUP_MARGIN })

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (sheetRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('.MuiModal-root')) return
      if (
        target instanceof Element &&
        target.closest('.reader-lookup-mark, .reader-bookmark-mark, .reader-vocab-mark')
      ) {
        return
      }
      onClose()
    }

    const timer = window.setTimeout(() => {
      document.addEventListener('pointerdown', onPointerDown)
    }, 0)

    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [onClose])

  useLayoutEffect(() => {
    if (placement !== 'popup') return
    const sheet = sheetRef.current
    if (!sheet) return

    const width = Math.min(POPUP_WIDTH, window.innerWidth - POPUP_MARGIN * 2)
    const height = sheet.offsetHeight
    const anchor = anchorRect
    const centerX = anchor ? anchor.left + anchor.width / 2 : window.innerWidth / 2
    let left = centerX - width / 2
    left = Math.min(Math.max(POPUP_MARGIN, left), window.innerWidth - width - POPUP_MARGIN)

    let top: number
    if (anchor) {
      const below = anchor.bottom + POPUP_GAP
      const above = anchor.top - height - POPUP_GAP
      const fitsBelow = below + height <= window.innerHeight - POPUP_MARGIN
      top = fitsBelow ? below : Math.max(POPUP_MARGIN, above)
    } else {
      top = Math.max(POPUP_MARGIN, window.innerHeight * 0.28)
    }

    setPopupPos({ top, left })
  }, [placement, anchorRect, status, translation, meanings, sentenceTranslation, error])

  const isKindle = theme.id === 'kindle'
  const surface =
    theme.id === 'black'
      ? { background: theme.sheet, color: theme.text }
      : { background: theme.sheet, color: theme.text }

  const softShadow = isKindle
    ? placement === 'popup'
      ? '0 1px 0 rgba(0,0,0,0.12), 0 8px 20px rgba(0,0,0,0.08)'
      : '0 -1px 0 rgba(0,0,0,0.1)'
    : placement === 'popup'
      ? '0 12px 36px rgba(0,0,0,0.22)'
      : '0 -8px 30px rgba(0,0,0,0.12)'

  const sharedSx = {
    ...surface,
    boxShadow: softShadow,
    border: isKindle ? `1px solid ${theme.muted}44` : undefined,
    maxHeight: placement === 'popup' ? '48vh' : '44vh',
    overflow: 'auto',
    px: 2,
    pt: 1.5,
    pb: 1.5,
  }

  const placementSx =
    placement === 'popup'
      ? {
          position: 'fixed' as const,
          zIndex: 20,
          top: popupPos.top,
          left: popupPos.left,
          width: `min(${POPUP_WIDTH}px, calc(100vw - ${POPUP_MARGIN * 2}px))`,
          borderRadius: '8px',
          boxShadow: softShadow,
        }
      : placement === 'top'
        ? {
            flexShrink: 0,
            borderRadius: '0 0 8px 8px',
            boxShadow: softShadow,
          }
        : {
            flexShrink: 0,
            borderRadius: '8px 8px 0 0',
            boxShadow: softShadow,
          }

  return (
    <Box
      ref={sheetRef}
      className={placement === 'popup' ? 'translation-sheet translation-sheet-popup' : 'translation-sheet'}
      role="dialog"
      aria-label="Tradução"
      sx={{ ...sharedSx, ...placementSx }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="body2" sx={{ flex: 1, opacity: 0.7 }}>
          {isWordContext ? 'Neste contexto' : 'Seleção · inglês → português'}
        </Typography>
        <IconButton aria-label="Fechar tradução" onClick={onClose} sx={{ color: 'inherit' }}>
          <CloseIcon />
        </IconButton>
      </Box>
      {status === 'loading' && !translation && <CircularProgress size={22} />}
      {status === 'error' && <Typography color="error">{error}</Typography>}
      {(status === 'ready' || (status === 'loading' && translation)) && translation && (
        <>
          <Typography sx={{ fontSize: 20, fontWeight: 600, mb: sentenceTranslation || meanings.length ? 1 : 1.5 }}>
            {translation}
          </Typography>
          {status === 'loading' && (
            <Typography variant="body2" sx={{ opacity: 0.65, mb: 1 }}>
              Atualizando contexto…
            </Typography>
          )}
          {sentenceTranslation && (
            <Box sx={{ mb: meanings.length ? 1.25 : 1.5 }}>
              <Typography variant="body2" sx={{ opacity: 0.65, mb: 0.35 }}>
                Frase
              </Typography>
              <Typography sx={{ fontSize: 15, lineHeight: 1.45, opacity: 0.9 }}>
                {sentenceTranslation}
              </Typography>
            </Box>
          )}
          {meanings.length > 0 && (
            <Box sx={{ mb: 1.5 }}>
              <Typography variant="body2" sx={{ opacity: 0.65, mb: 0.35 }}>
                Outros significados
              </Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
                {meanings.map((meaning) => (
                  <Typography key={meaning} component="li" sx={{ fontSize: 16, mb: 0.35, opacity: 0.88 }}>
                    {meaning}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}
        </>
      )}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onSpeak} sx={{ color: 'inherit', borderColor: 'currentColor' }}>
          Ouvir
        </Button>
        <Button
          variant="outlined"
          onClick={onBookmark}
          startIcon={bookmarked ? <BookmarkIcon /> : <BookmarkBorderIcon />}
          sx={{ color: 'inherit', borderColor: 'currentColor' }}
        >
          {bookmarked ? 'Marcado' : 'Marcar'}
        </Button>
        <Button variant="contained" disabled={status !== 'ready'} onClick={onSave}>
          {saved ? 'Remover' : 'Salvar'}
        </Button>
        <Button
          variant="outlined"
          disabled={status !== 'ready' || !translation}
          onClick={onRecheck}
          sx={{ color: 'inherit', borderColor: 'currentColor' }}
        >
          Não parece certo
        </Button>
      </Box>
    </Box>
  )
}
