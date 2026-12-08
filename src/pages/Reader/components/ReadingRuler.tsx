import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import { Box } from '@mui/material'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type { ReadingRulerHandle, ReadingRulerMode } from '../../../types/preferences.ts'

const DEFAULT_BAND = 36
const HANDLE_SIZE = 18

export function ReadingRuler({
  scrollerRef,
  mode,
  handle,
  accent,
  top: controlledTop,
  onTopChange,
  onBandChange,
}: {
  scrollerRef: RefObject<HTMLElement | null>
  mode: ReadingRulerMode
  handle: ReadingRulerHandle
  accent: string
  top?: number
  onTopChange?: (top: number) => void
  onBandChange?: (band: number) => void
}) {
  const [internalTop, setInternalTop] = useState(120)
  const top = controlledTop ?? internalTop
  const [band, setBand] = useState(DEFAULT_BAND)
  const [dragging, setDragging] = useState(false)
  const draggingRef = useRef(false)
  const startYRef = useRef(0)
  const startTopRef = useRef(0)

  const setTop = useCallback(
    (value: number | ((current: number) => number)) => {
      const current = top
      const next = typeof value === 'function' ? value(current) : value
      if (onTopChange) onTopChange(next)
      else setInternalTop(next)
    },
    [onTopChange, top],
  )

  const clampTop = useCallback(
    (value: number) => {
      const scroller = scrollerRef.current
      const max = scroller ? scroller.clientHeight - band - 8 : window.innerHeight - band
      return Math.min(Math.max(8, value), Math.max(8, max))
    },
    [band, scrollerRef],
  )

  useEffect(() => {
    onBandChange?.(band)
  }, [band, onBandChange])

  useEffect(() => {
    setTop((current) => clampTop(current))
  }, [clampTop, mode, setTop])

  useEffect(() => {
    if (mode === 'off') return
    const onResize = () => setTop((current) => clampTop(current))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [clampTop, mode])

  if (mode === 'off') return null

  const onPointerDown = (event: ReactPointerEvent) => {
    event.preventDefault()
    event.stopPropagation()
    draggingRef.current = true
    setDragging(true)
    startYRef.current = event.clientY
    startTopRef.current = top
    ;(event.target as HTMLElement).setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent) => {
    if (!draggingRef.current) return
    const delta = event.clientY - startYRef.current
    setTop(clampTop(startTopRef.current + delta))
  }

  const onPointerUp = () => {
    draggingRef.current = false
    setDragging(false)
  }

  const onBandResize = (event: ReactPointerEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const start = event.clientY
    const startBand = band
    const target = event.currentTarget as HTMLElement
    target.setPointerCapture?.(event.pointerId)

    const move = (moveEvent: PointerEvent) => {
      const next = Math.min(120, Math.max(28, startBand + (moveEvent.clientY - start)))
      setBand(next)
      setTop((current) => clampTop(current))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const bandLeft = handle === 'left' ? HANDLE_SIZE + 4 : 8
  const bandRight = handle === 'right' ? HANDLE_SIZE + 4 : 8
  const showHandle = handle !== 'none'

  return (
    <Box
      className="reading-ruler-layer"
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 5,
        overflow: 'hidden',
      }}
    >
      {mode === 'focus' && (
        <>
          <Box
            sx={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: top,
              bgcolor: 'rgba(0,0,0,0.28)',
            }}
          />
          <Box
            sx={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: top + band,
              bottom: 0,
              bgcolor: 'rgba(0,0,0,0.28)',
            }}
          />
        </>
      )}

      <Box
        role="slider"
        aria-label="Arrastar régua de leitura"
        aria-valuenow={Math.round(top)}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={(event: ReactKeyboardEvent) => {
          if (event.key === 'ArrowDown') setTop((value) => clampTop(value + 12))
          if (event.key === 'ArrowUp') setTop((value) => clampTop(value - 12))
        }}
        sx={{
          position: 'absolute',
          left: bandLeft,
          right: bandRight,
          top,
          height: band,
          pointerEvents: 'auto',
          touchAction: 'none',
          cursor: dragging ? 'grabbing' : 'grab',
          borderTop: mode === 'bar' ? `2px solid ${accent}99` : `1px solid ${accent}55`,
          borderBottom: mode === 'bar' ? `2px solid ${accent}99` : `1px solid ${accent}55`,
          bgcolor: mode === 'bar' ? `${accent}18` : 'transparent',
          boxShadow: mode === 'focus' ? `inset 0 0 0 1px ${accent}33` : undefined,
          userSelect: 'none',
        }}
      />

      {showHandle && (
        <Box
          aria-hidden
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          sx={{
            position: 'absolute',
            left: handle === 'left' ? 2 : 'auto',
            right: handle === 'right' ? 2 : 'auto',
            top: top + band / 2 - 16,
            width: HANDLE_SIZE,
            height: 32,
            borderRadius: '999px',
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'auto',
            touchAction: 'none',
            cursor: dragging ? 'grabbing' : 'grab',
            bgcolor: `${accent}b8`,
            color: '#fff',
            boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
            userSelect: 'none',
          }}
        >
          <DragIndicatorIcon sx={{ fontSize: 14, transform: 'rotate(90deg)' }} />
        </Box>
      )}

      {mode === 'focus' && (
        <Box
          aria-label="Ajustar altura da faixa"
          onPointerDown={onBandResize}
          sx={{
            position: 'absolute',
            left: '50%',
            transform: 'translateX(-50%)',
            top: top + band - 1,
            width: 28,
            height: 3,
            borderRadius: 999,
            pointerEvents: 'auto',
            touchAction: 'none',
            cursor: 'ns-resize',
            bgcolor: `${accent}88`,
            '&::before': {
              content: '""',
              position: 'absolute',
              left: -12,
              right: -12,
              top: -10,
              bottom: -10,
            },
          }}
        />
      )}
    </Box>
  )
}
