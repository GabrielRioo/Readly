import BookmarkIcon from '@mui/icons-material/Bookmark'
import { Box } from '@mui/material'
import type { PageRibbonMarker } from '../../../types/book.ts'

export function PageRibbonBookmark({
  scrollerHeight,
  scrollTop,
  sectionIndex,
  marker,
  expanded,
  accent,
  onToggle,
}: {
  scrollerHeight: number
  scrollTop: number
  sectionIndex: number
  marker: PageRibbonMarker | null
  expanded: boolean
  accent: string
  onToggle: () => void
}) {
  const activeOnSection = marker && marker.sectionIndex === sectionIndex
  const markerTop =
    activeOnSection && scrollerHeight > 0
      ? marker.scrollRatio * scrollerHeight
      : scrollTop + 72

  return (
    <Box
      component="button"
      type="button"
      aria-label={
        activeOnSection
          ? expanded
            ? 'Recolher marcador de página'
            : 'Marcador de página — ir até onde parou a leitura'
          : 'Colocar marcador de página neste trecho'
      }
      onClick={onToggle}
      className={`page-ribbon-bookmark${expanded ? ' page-ribbon-bookmark-expanded' : ''}`}
      sx={{
        position: 'absolute',
        right: 4,
        top: markerTop,
        zIndex: 6,
        border: 0,
        padding: 0,
        cursor: 'pointer',
        background: 'transparent',
        width: expanded ? 22 : 14,
        height: expanded ? 52 : 28,
        opacity: expanded ? 1 : 0.48,
        transition: 'width 160ms ease, height 160ms ease, opacity 160ms ease',
        filter: expanded ? 'none' : 'saturate(0.85)',
      }}
    >
      <Box
        sx={{
          width: '100%',
          height: '100%',
          borderRadius: '4px 0 0 4px',
          bgcolor: accent,
          boxShadow: expanded ? `0 4px 14px ${accent}55` : `inset 0 0 0 1px rgba(255,255,255,0.25)`,
          clipPath: expanded
            ? 'polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)'
            : 'polygon(0 0, 100% 0, 100% 70%, 50% 88%, 0 70%)',
          display: 'grid',
          placeItems: expanded ? 'center' : 'flex-start',
          pt: expanded ? 0.5 : 0.35,
        }}
      >
        {expanded && <BookmarkIcon sx={{ fontSize: 14, color: '#fff' }} />}
      </Box>
    </Box>
  )
}