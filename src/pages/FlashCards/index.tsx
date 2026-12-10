import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined'
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TranslationRecheckDialog } from '../../components/TranslationRecheckDialog.tsx'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSpeech } from '../../hooks/useSpeech.ts'
import { recheckTranslation, rememberTranslation, type RecheckOption } from '../../services/translationService.ts'
import { errorMessage } from '../../utils/text.ts'
import type { ReaderNavigationState } from '../../types/readerNavigation.ts'
import { FlashcardReportDialog } from './components/FlashcardReportDialog.tsx'
import { FlashCardsHelpDialog } from './components/FlashCardsHelpDialog.tsx'
import { flashcardMnemonicHint, useFlashCards } from './hooks/useFlashCards.ts'

export function FlashCardsPage() {
  const flash = useFlashCards()
  const { preferences } = usePreferences()
  const speech = useSpeech(preferences.speechRate, preferences.voiceURI)
  const navigate = useNavigate()
  const [helpOpen, setHelpOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [showContextHint, setShowContextHint] = useState(false)
  const [showMnemonicHint, setShowMnemonicHint] = useState(false)
  const [usedHint, setUsedHint] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)
  const [checkStatus, setCheckStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [checkOptions, setCheckOptions] = useState<RecheckOption[]>([])
  const [checkError, setCheckError] = useState<string | null>(null)

  useEffect(() => {
    setShowContextHint(false)
    setShowMnemonicHint(false)
    setUsedHint(false)
  }, [flash.current?.id])

  async function checkTranslation() {
    const card = flash.current
    if (!card) return
    setCheckOpen(true)
    setCheckStatus('loading')
    setCheckOptions([])
    setCheckError(null)
    try {
      const result = await recheckTranslation({
        text: card.source,
        current: card.translation,
        context: card.context,
        after: card.contextAfter,
      })
      setCheckOptions(result.options)
      setCheckStatus('ready')
    } catch (caught: unknown) {
      setCheckError(errorMessage(caught, 'Não foi possível checar agora.'))
      setCheckStatus('error')
    }
  }

  return (
    <Box sx={{ px: 2, pt: 'calc(20px + env(safe-area-inset-top))', pb: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 0.5 }}>
        <Typography
          component="h1"
          sx={{
            flex: 1,
            fontFamily: '"Literata Variable", Palatino, serif',
            fontWeight: 650,
            fontSize: '2rem',
            letterSpacing: '-0.03em',
          }}
        >
          FlashCards
        </Typography>
        {flash.stats.total > 0 && (
          <Button color="inherit" onClick={() => setClearOpen(true)} sx={{ mt: 0.5 }}>
            Limpar
          </Button>
        )}
        <IconButton aria-label="Como funcionam os FlashCards" onClick={() => setHelpOpen(true)}>
          <HelpOutlineOutlinedIcon />
        </IconButton>
      </Box>
      <Typography color="text.secondary" sx={{ mb: 2, lineHeight: 1.55 }}>
        Revisão espaçada (SM-2) com as palavras do seu vocabulário. Mostre a resposta e diga o quão
        fácil foi lembrar.
      </Typography>
      <FlashCardsHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      <Dialog open={clearOpen} onClose={() => setClearOpen(false)}>
        <DialogTitle>Limpar flashcards</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Todas as palavras saem da revisão. Elas continuam salvas no vocabulário.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClearOpen(false)}>Cancelar</Button>
          <Button
            color="error"
            onClick={() => {
              void flash.clearDeck()
              setClearOpen(false)
            }}
          >
            Limpar
          </Button>
        </DialogActions>
      </Dialog>

      {flash.status === 'loading' && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}
      {flash.status === 'error' && <Alert severity="error">Não foi possível abrir os flashcards.</Alert>}
      {speech.error && (
        <Alert severity="warning" onClose={speech.clearError} sx={{ mb: 2 }}>
          {speech.error}
        </Alert>
      )}

      {flash.status === 'ready' && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 1,
              mb: 2,
            }}
          >
            <Stat label="Na fila" value={flash.stats.dueCount} />
            <Stat label="Aprendendo" value={flash.stats.learning} />
            <Stat label="Total" value={flash.stats.total} />
          </Box>

          {flash.stats.total === 0 && (
            <Typography className="fade-up">
              {flash.stats.saved > 0
                ? 'Nenhuma palavra na revisão. As que você já sabe continuam no vocabulário.'
                : 'Salve palavras no leitor para estudar aqui.'}
            </Typography>
          )}

          {flash.stats.total > 0 && flash.queueLength === 0 && (
            <Box className="fade-up" sx={{ textAlign: 'center', py: 4 }}>
              <Typography variant="h2" sx={{ mb: 1 }}>
                Sessão concluída
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                {flash.sessionDone > 0
                  ? `Você revisou ${flash.sessionDone} card(s). Volte mais tarde para os próximos.`
                  : 'Nenhum card vencido agora. Bom sinal — o espaçamento está funcionando.'}
              </Typography>
              <Button variant="outlined" onClick={flash.restartSession}>
                Atualizar fila
              </Button>
            </Box>
          )}

          {flash.current && (
            <Box className="fade-up" sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Card {flash.sessionDone + 1} · restantes {flash.queueLength}
              </Typography>

              {!flash.flipped && (
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button
                    size="small"
                    variant={showContextHint ? 'contained' : 'outlined'}
                    startIcon={<MenuBookOutlinedIcon />}
                    disabled={!flash.current.context}
                    onClick={() => {
                      setShowContextHint((value) => !value)
                      setUsedHint(true)
                    }}
                  >
                    Contexto
                  </Button>
                  <Button
                    size="small"
                    variant={showMnemonicHint ? 'contained' : 'outlined'}
                    startIcon={<LightbulbOutlinedIcon />}
                    onClick={() => {
                      setShowMnemonicHint((value) => !value)
                      setUsedHint(true)
                    }}
                  >
                    Dica
                  </Button>
                </Box>
              )}

              {!flash.flipped && showContextHint && flash.current.context && (
                <Box sx={{ px: 0.5 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.35 }}>
                    Trecho completo
                  </Typography>
                  <Typography lang="en" component="div" sx={{ fontStyle: 'italic', lineHeight: 1.45 }}>
                    {highlightTermInContext(flash.current.context, flash.current.source)}
                  </Typography>
                </Box>
              )}

              {!flash.flipped && showMnemonicHint && (
                <HintBlock translation={flash.current.translation} />
              )}

              <Box
                onClick={flash.flip}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    flash.flip()
                  }
                }}
                sx={{
                  minHeight: 220,
                  borderRadius: '8px',
                  px: 2.5,
                  py: 3,
                  display: 'grid',
                  placeItems: 'center',
                  textAlign: 'center',
                  cursor: 'pointer',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: '0 10px 28px rgba(0,0,0,0.06)',
                  userSelect: 'none',
                }}
              >
                {!flash.flipped ? (
                  <>
                    <Typography
                      lang="en"
                      sx={{
                        fontFamily: '"Literata Variable", Palatino, serif',
                        fontSize: '1.85rem',
                        fontWeight: 650,
                        lineHeight: 1.3,
                      }}
                    >
                      {flash.current.source}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                      Toque para ver a resposta
                    </Typography>
                  </>
                ) : (
                  <Box sx={{ width: '100%' }}>
                    <Typography
                      lang="en"
                      sx={{
                        fontFamily: '"Literata Variable", Palatino, serif',
                        fontSize: '1.35rem',
                        fontWeight: 650,
                        mb: 1,
                      }}
                    >
                      {flash.current.source}
                    </Typography>
                    <Typography sx={{ fontSize: '1.55rem', fontWeight: 650, mb: 1.5 }}>
                      {flash.current.translation}
                    </Typography>
                    {flash.current.context && (
                      <Box sx={{ mb: 1.25, textAlign: 'left' }}>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.35 }}>
                          Contexto
                        </Typography>
                        <Typography lang="en" component="div" sx={{ fontStyle: 'italic', lineHeight: 1.45 }}>
                          {highlightTermInContext(flash.current.context, flash.current.source)}
                        </Typography>
                        {flash.current.contextTranslation && (
                          <Typography sx={{ mt: 0.75, lineHeight: 1.45, opacity: 0.9 }}>
                            {flash.current.contextTranslation}
                          </Typography>
                        )}
                      </Box>
                    )}
                    {flash.current.bookTitle && (
                      <Typography variant="body2" color="text.secondary">
                        {flash.current.bookTitle}
                      </Typography>
                    )}
                  </Box>
                )}
              </Box>

              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                <IconButton
                  aria-label={`Ouvir ${flash.current.source}`}
                  onClick={() => void speech.speak(flash.current!.source)}
                >
                  <VolumeUpOutlinedIcon />
                </IconButton>
                {typeof flash.current.sectionIndex === 'number' && (
                  <Button
                    size="small"
                    onClick={() => {
                      const state: ReaderNavigationState = {
                        focusVocabulary: {
                          entryId: flash.current!.id,
                          sectionIndex: flash.current!.sectionIndex!,
                        },
                      }
                      navigate(`/read/${flash.current!.bookId}`, { state })
                    }}
                  >
                    Abrir no livro
                  </Button>
                )}
                <IconButton aria-label="Reportar ou corrigir tradução" onClick={() => setReportOpen(true)}>
                  <FlagOutlinedIcon />
                </IconButton>
                {flash.flipped && (
                  <Button size="small" onClick={() => void checkTranslation()}>
                    Não parece certo
                  </Button>
                )}
                <Button size="small" onClick={() => void flash.knowCard(flash.current.id)}>
                  Já sei
                </Button>
              </Box>
              <TranslationRecheckDialog
                open={checkOpen}
                source={flash.current.source}
                current={flash.current.translation}
                status={checkStatus}
                options={checkOptions}
                error={checkError}
                onClose={() => setCheckOpen(false)}
                onChoose={(option) => {
                  if (option.kind !== 'gloss') return
                  const card = flash.current
                  if (!card) return
                  void flash.fixTranslation(card.id, option.text)
                  void rememberTranslation(card.source, option.text, {
                    context: card.context,
                    after: card.contextAfter,
                  })
                  setCheckOpen(false)
                }}
              />
              <FlashcardReportDialog
                open={reportOpen}
                source={flash.current.source}
                translation={flash.current.translation}
                onClose={() => setReportOpen(false)}
                onSave={(value) => {
                  void flash.fixTranslation(flash.current!.id, value)
                  setReportOpen(false)
                }}
                onRemove={() => {
                  void flash.removeCard(flash.current!.id)
                  setReportOpen(false)
                }}
              />

              {flash.flipped ? (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 1,
                  }}
                >
                  <GradeButton label="Errei" hint="10 min" color="#b42318" onClick={() => void flash.grade('again')} />
                  <GradeButton label="Difícil" hint="curto" color="#b54708" onClick={() => void flash.grade('hard')} />
                  <GradeButton
                    label="Bem"
                    hint="normal"
                    color="#027a48"
                    disabled={usedHint}
                    onClick={() => void flash.grade('good')}
                  />
                  <GradeButton
                    label="Fácil"
                    hint="longo"
                    color="#175cd3"
                    disabled={usedHint}
                    onClick={() => void flash.grade('easy')}
                  />
                </Box>
              ) : (
                <Button variant="contained" onClick={flash.flip}>
                  Mostrar resposta
                </Button>
              )}
            </Box>
          )}
        </>
      )}
    </Box>
  )
}

function HintBlock({ translation }: { translation: string }) {
  const hint = flashcardMnemonicHint(translation)
  return (
    <Box sx={{ px: 0.5, display: 'grid', gap: 0.75 }}>
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.35 }}>
          Letras
        </Typography>
        <Typography sx={{ fontSize: '1.1rem', letterSpacing: '0.04em' }}>{hint.mask}</Typography>
      </Box>
      {hint.ideas.length > 0 && (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.35 }}>
            Possíveis ideias
          </Typography>
          {hint.ideas.map((idea) => (
            <Typography key={idea} sx={{ lineHeight: 1.45 }}>
              {idea}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  )
}

function highlightTermInContext(context: string, term: string) {
  const needle = term.replace(/\s+/g, ' ').trim()
  if (!needle) return context
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = context.split(new RegExp(`(${escaped})`, 'ig'))
  return parts.map((part, index) =>
    part.toLowerCase() === needle.toLowerCase() ? (
      <Box
        key={`${part}-${index}`}
        component="mark"
        sx={{
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          px: 0.45,
          borderRadius: 0.6,
          fontStyle: 'normal',
          fontWeight: 700,
        }}
      >
        {part}
      </Box>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Box
      sx={{
        borderRadius: '8px',
        px: 1.25,
        py: 1,
        bgcolor: 'action.hover',
        textAlign: 'center',
      }}
    >
      <Typography sx={{ fontWeight: 700, fontSize: '1.15rem', lineHeight: 1.2 }}>{value}</Typography>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Box>
  )
}

function GradeButton({
  label,
  hint,
  color,
  disabled,
  onClick,
}: {
  label: string
  hint: string
  color: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Button
      disabled={disabled}
      onClick={onClick}
      sx={{
        flexDirection: 'column',
        py: 1.1,
        minWidth: 0,
        color,
        border: `1px solid ${color}55`,
        bgcolor: `${color}12`,
        '&:hover': { bgcolor: `${color}22` },
      }}
    >
      <Box component="span" sx={{ fontWeight: 700, fontSize: 13, lineHeight: 1.2 }}>
        {label}
      </Box>
      <Box component="span" sx={{ fontSize: 11, opacity: 0.75 }}>
        {hint}
      </Box>
    </Button>
  )
}
