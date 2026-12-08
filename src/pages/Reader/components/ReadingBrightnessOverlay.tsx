import { Box } from '@mui/material'

/** Adjustable full-screen dimming (like lowering display brightness). */
export function ReadingBrightnessOverlay({ strength }: { strength: number }) {
  if (strength <= 0) return null
  const opacity = (strength / 100) * 0.55
  return (
    <Box
      aria-hidden
      className="reading-brightness-overlay"
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 30,
        bgcolor: `rgba(0,0,0,${opacity.toFixed(3)})`,
        transition: 'background-color 120ms ease',
      }}
    />
  )
}