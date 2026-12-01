import { CssBaseline, ThemeProvider } from '@mui/material'
import { useEffect, type ReactNode } from 'react'
import { usePreferences } from '../hooks/usePreferences.ts'
import { appThemeFor } from '../theme/appTheme.ts'

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const { preferences } = usePreferences()
  const theme = appThemeFor(preferences.theme)

  useEffect(() => {
    document.documentElement.dataset.appTheme = preferences.theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (!meta) return
    const colors: Record<string, string> = {
      default: '#1f4d3a',
      sepia: '#8a5a2b',
      black: '#121417',
      kindle: '#efece4',
    }
    meta.setAttribute('content', colors[preferences.theme] ?? colors.default)
  }, [preferences.theme])

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
