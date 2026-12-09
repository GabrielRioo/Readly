import { Box } from '@mui/material'
import type { PageTranslationMode } from '../../../types/preferences.ts'

export interface TranslatedSentence {
  original: string
  translation: string
}

export function PageTranslationView({
  mode,
  paragraphs,
  fontSize,
  lineHeight,
  kindle,
  onRecheck,
}: {
  mode: Exclude<PageTranslationMode, 'off'>
  paragraphs: TranslatedSentence[][]
  fontSize: number
  lineHeight: number
  kindle: boolean
  onRecheck: (paragraphIndex: number, sentenceIndex: number) => void
}) {
  return (
    <Box
      sx={{
        maxWidth: kindle ? 640 : 680,
        mx: 'auto',
        px: kindle ? { xs: 2.75, sm: 4 } : 2.5,
        pt: kindle ? 2.5 : 2,
        pb: 4,
      }}
    >
      <Box className="reader-page-start" aria-hidden>
        <span className="reader-page-start-rule" />
        <span className="reader-page-start-label">Início da página</span>
      </Box>
      <Box
        className="reader-html"
        lang={mode === 'replace' ? 'pt' : 'en'}
        sx={{
          fontFamily: '"Literata Variable", "Iowan Old Style", Palatino, Georgia, serif',
          fontSize,
          lineHeight: kindle ? Math.max(lineHeight, 1.7) : lineHeight,
        }}
      >
        {mode === 'replace'
          ? paragraphs.map((sentences, index) => (
              <div key={index}>
                <p>{sentences.map((sentence) => sentence.translation).join(' ')}</p>
                {sentences.map((sentence, sentenceIndex) => (
                  <RecheckButton
                    key={`${sentence.original}-${sentenceIndex}`}
                    label={sentence.original}
                    onClick={() => onRecheck(index, sentenceIndex)}
                  />
                ))}
              </div>
            ))
          : paragraphs.map((sentences, index) => (
              <div key={index} className="reader-bilingual-paragraph">
                {sentences.map((sentence, sentenceIndex) => (
                  <div key={sentenceIndex} className="reader-bilingual-pair">
                    <p className="reader-bilingual-original" lang="en">
                      {sentence.original}
                    </p>
                    <p className="reader-bilingual-translation" lang="pt">
                      {sentence.translation}
                    </p>
                    <RecheckButton label={sentence.original} onClick={() => onRecheck(index, sentenceIndex)} />
                  </div>
                ))}
              </div>
            ))}
      </Box>
    </Box>
  )
}

function RecheckButton({ label, onClick }: { label: string; onClick: () => void }) {
  const hint = label.length > 42 ? `${label.slice(0, 42)}…` : label
  return (
    <Box
      component="button"
      type="button"
      title={label}
      onClick={onClick}
      sx={{
        display: 'block',
        mt: 0.25,
        mb: 1.25,
        p: 0,
        border: 0,
        bgcolor: 'transparent',
        color: 'inherit',
        opacity: 0.55,
        font: 'inherit',
        fontSize: '0.78rem',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <Box component="span" sx={{ textDecoration: 'underline' }}>
        Não parece certo
      </Box>
      {hint ? ` · ${hint}` : ''}
    </Box>
  )
}
