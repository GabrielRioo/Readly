import { Box } from '@mui/material'
import type { SelectionPreviewState } from '../hooks/useTouchSelectionPreview.ts'

export function SelectionPreview({ preview }: { preview: SelectionPreviewState }) {
  const top = Math.max(12, preview.y - 72)
  const left = Math.min(window.innerWidth - 16, Math.max(16, preview.x))

  return (
    <Box
      aria-hidden
      sx={{
        position: 'fixed',
        zIndex: 24,
        top,
        left,
        transform: 'translate(-50%, -100%)',
        pointerEvents: 'none',
        maxWidth: 'min(70vw, 320px)',
        px: 1.25,
        py: 0.75,
        borderRadius: '10px',
        bgcolor: 'rgba(20, 20, 20, 0.92)',
        color: '#fff',
        fontFamily: '"Literata Variable", Palatino, Georgia, serif',
        fontSize: 16,
        lineHeight: 1.35,
        boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      }}
    >
      {preview.text}
    </Box>
  )
}
