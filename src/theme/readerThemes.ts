export const readerThemeIds = ['default', 'sepia', 'black', 'kindle'] as const

export type ReaderThemeId = (typeof readerThemeIds)[number]

export interface ReaderTheme {
  id: ReaderThemeId
  label: string
  background: string
  text: string
  muted: string
  accent: string
  vocab: string
  sheet: string
  selection: string
}

export const readerThemes: Record<ReaderThemeId, ReaderTheme> = {
  default: {
    id: 'default',
    label: 'Padrão',
    background: '#f7f8f6',
    text: '#1a1f1c',
    muted: '#5c6560',
    accent: '#1f4d3a',
    vocab: '#b45309',
    sheet: '#ffffff',
    selection: 'rgba(31, 77, 58, 0.22)',
  },
  sepia: {
    id: 'sepia',
    label: 'Sépia',
    background: '#f3e6d0',
    text: '#3e2f1c',
    muted: '#6d5644',
    accent: '#8a5a2b',
    vocab: '#c2410c',
    sheet: '#fff6e8',
    selection: 'rgba(138, 90, 43, 0.28)',
  },
  black: {
    id: 'black',
    label: 'Preto',
    background: '#121417',
    text: '#e7e2d6',
    muted: '#a39e93',
    accent: '#d7b07a',
    vocab: '#f0b429',
    sheet: '#1c2128',
    selection: 'rgba(215, 176, 122, 0.35)',
  },
  kindle: {
    id: 'kindle',
    label: 'Kindle',
    // Soft paper + charcoal ink (easier on emissive screens than pure #000/#fff).
    background: '#efece4',
    text: '#2a2a2a',
    muted: '#6a675f',
    accent: '#3d3d3d',
    vocab: '#4a463c',
    sheet: '#e7e4db',
    selection: 'rgba(42, 42, 42, 0.14)',
  },
}

export function isReaderThemeId(value: unknown): value is ReaderThemeId {
  return (
    value === 'default' || value === 'sepia' || value === 'black' || value === 'kindle'
  )
}

export function nextReaderTheme(current: ReaderThemeId): ReaderThemeId {
  const index = readerThemeIds.indexOf(current)
  return readerThemeIds[(index + 1) % readerThemeIds.length] ?? 'default'
}
