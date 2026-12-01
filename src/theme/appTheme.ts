import { createTheme, type Theme, type ThemeOptions } from '@mui/material/styles'
import type { ReaderThemeId } from './readerThemes.ts'

const shared: ThemeOptions = {
  typography: {
    fontFamily: '"Outfit Variable", "Segoe UI", sans-serif',
    h1: { fontWeight: 600, letterSpacing: '-0.03em', fontSize: '2rem' },
    h2: { fontWeight: 600, letterSpacing: '-0.03em', fontSize: '1.5rem' },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiIconButton: {
      styleOverrides: {
        root: { width: 44, height: 44 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 14 },
      },
    },
  },
}

function buildTheme(
  palette: ThemeOptions['palette'],
  hoverShadow: string,
  mode: 'light' | 'dark' = 'light',
  extras?: ThemeOptions['components'],
): Theme {
  return createTheme({
    ...shared,
    palette: {
      mode,
      ...palette,
    },
    components: {
      ...shared.components,
      MuiButton: {
        styleOverrides: {
          root: { minHeight: 44, textTransform: 'none', fontWeight: 600 },
          contained: {
            boxShadow: 'none',
            '&:hover': { boxShadow: hoverShadow },
          },
        },
      },
      MuiBottomNavigation: {
        styleOverrides: {
          root: {
            backgroundColor: mode === 'dark' ? 'rgba(18, 20, 23, 0.96)' : 'rgba(247, 248, 246, 0.96)',
          },
        },
      },
      ...extras,
    },
  })
}

export const appTheme = buildTheme(
  {
    primary: { main: '#1f4d3a' },
    secondary: { main: '#8a5a2b' },
    background: { default: '#e7eee9', paper: '#f7f8f6' },
    text: { primary: '#1a1f1c', secondary: '#5c6560' },
  },
  '0 6px 16px rgba(31, 77, 58, 0.22)',
)

export const sepiaAppTheme = buildTheme(
  {
    primary: { main: '#8a5a2b' },
    secondary: { main: '#6d5644' },
    background: { default: '#efe3cf', paper: '#fff6e8' },
    text: { primary: '#3e2f1c', secondary: '#6d5644' },
  },
  '0 6px 16px rgba(138, 90, 43, 0.22)',
)

export const blackAppTheme = buildTheme(
  {
    primary: { main: '#d7b07a' },
    secondary: { main: '#a39e93' },
    background: { default: '#121417', paper: '#1c2128' },
    text: { primary: '#e7e2d6', secondary: '#a39e93' },
  },
  '0 6px 16px rgba(0, 0, 0, 0.35)',
  'dark',
)

/** E-ink Kindle look: warm paper, charcoal ink, flat grayscale chrome. */
export const kindleAppTheme = buildTheme(
  {
    primary: { main: '#2a2a2a', contrastText: '#efece4' },
    secondary: { main: '#6a675f' },
    divider: '#c7c3b8',
    background: { default: '#e7e4db', paper: '#efece4' },
    text: { primary: '#2a2a2a', secondary: '#5c594f' },
    action: {
      active: '#2a2a2a',
      hover: 'rgba(42, 42, 42, 0.06)',
      selected: 'rgba(42, 42, 42, 0.1)',
    },
  },
  'none',
  'light',
  {
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          backgroundColor: '#efece4',
          borderTop: '1px solid #c7c3b8',
        },
      },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: {
          color: '#6a675f',
          '&.Mui-selected': { color: '#2a2a2a' },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#efece4',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#b8b4a8' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#8a867b' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#2a2a2a' },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { minHeight: 44, textTransform: 'none', fontWeight: 600 },
        contained: {
          boxShadow: 'none',
          backgroundColor: '#2a2a2a',
          color: '#efece4',
          '&:hover': { backgroundColor: '#1a1a1a', boxShadow: 'none' },
        },
        outlined: {
          borderColor: '#b8b4a8',
          color: '#2a2a2a',
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          width: 44,
          height: 44,
          color: '#2a2a2a',
          borderColor: '#b8b4a8',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#e7e4db',
          color: '#2a2a2a',
          border: '1px solid #c7c3b8',
        },
        standard: { backgroundColor: '#e7e4db', color: '#2a2a2a' },
      },
    },
  },
)

export function appThemeFor(themeId: ReaderThemeId): Theme {
  if (themeId === 'sepia') return sepiaAppTheme
  if (themeId === 'black') return blackAppTheme
  if (themeId === 'kindle') return kindleAppTheme
  return appTheme
}
