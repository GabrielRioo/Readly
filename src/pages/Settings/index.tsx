import {
  Alert,
  Box,
  FormControl,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Slider,
  Typography,
} from '@mui/material'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { speechRates } from '../../services/preferencesStorage.ts'
import {
  ONLINE_ENGLISH_VOICE_LABEL,
  ONLINE_ENGLISH_VOICE_URI,
  ONLINE_READING_VOICE_LABEL,
  ONLINE_READING_VOICE_URI,
} from '../../services/ttsService.ts'
import { readerThemeIds, readerThemes, type ReaderThemeId } from '../../theme/readerThemes.ts'
import {
  formatReadingGoal,
  pageTranslationModes,
  readingGoalMinuteOptions,
  readingRulerHandles,
  readingRulerModes,
  ttsFollowModes,
  translationPlacements,
  type PageTranslationMode,
  type ReadingRulerHandle,
  type ReadingRulerMode,
  type TranslationPlacement,
  type TtsFollowMode,
} from '../../types/preferences.ts'
import { useEnglishVoices } from './hooks/useEnglishVoices.ts'

const placementLabels: Record<TranslationPlacement, string> = {
  popup: 'Popup perto da palavra',
  top: 'Em cima (abaixo da barra)',
  bottom: 'Embaixo (acima do rodapé)',
}

const rulerLabels: Record<ReadingRulerMode, string> = {
  off: 'Desligada',
  bar: 'Barra transparente',
  focus: 'Foco (escurece o resto da página)',
}

const rulerHandleLabels: Record<ReadingRulerHandle, string> = {
  left: 'Botão à esquerda',
  right: 'Botão à direita',
  none: 'Sem botão (arraste a própria régua)',
}

const pageTranslationLabels: Record<PageTranslationMode, string> = {
  off: 'Desligada',
  replace: 'Só português (substitui o texto)',
  inline: 'Inglês com português abaixo',
}

const ttsFollowLabels: Record<TtsFollowMode, string> = {
  off: 'Sem acompanhamento de leitura',
  full: 'Acompanhamento completo (karaoke)',
  line: 'Parcial — só a linha atual',
}

export function SettingsPage() {
  const { preferences, update } = usePreferences()
  const voices = useEnglishVoices()

  return (
    <Box sx={{ px: 2, pt: 'calc(20px + env(safe-area-inset-top))', pb: 4, display: 'grid', gap: 3 }}>
      <Box>
        <Typography
          component="h1"
          sx={{
            fontFamily: '"Literata Variable", Palatino, serif',
            fontWeight: 650,
            fontSize: '2rem',
            letterSpacing: '-0.03em',
          }}
        >
          Ajustes
        </Typography>
        <Typography color="text.secondary">Leitura e voz do Readly ficam salvas neste aparelho.</Typography>
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Tema
        </Typography>
        <RadioGroup
          value={preferences.theme}
          onChange={(event) => update({ theme: event.target.value as ReaderThemeId })}
        >
          {readerThemeIds.map((themeId) => (
            <FormControlLabel
              key={themeId}
              value={themeId}
              control={<Radio />}
              label={
                themeId === 'kindle'
                  ? `${readerThemes[themeId].label} (e-ink / papel)`
                  : readerThemes[themeId].label
              }
            />
          ))}
        </RadioGroup>
        {preferences.theme === 'kindle' && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            O mais próximo possível de um Kindle neste aparelho: papel fosco, tinta cinza-carvão,
            tipografia serifada justificada, marcas em escala de cinza e menos azul na tela. Não
            substitui E Ink, mas reduz o cansaço em sessões longas. Dica: baixe o brilho e use luz
            quente do sistema.
          </Typography>
        )}
      </Box>

      <Box>
        <Typography variant="h2">Texto</Typography>
        <Typography id="font-size-label" sx={{ mt: 1 }}>
          Tamanho: {preferences.fontSize}px
        </Typography>
        <Slider
          aria-labelledby="font-size-label"
          min={16}
          max={28}
          step={1}
          value={preferences.fontSize}
          onChange={(_, value) => update({ fontSize: numberValue(value) })}
        />
        <Typography id="line-height-label">Altura da linha: {preferences.lineHeight.toFixed(2)}</Typography>
        <Slider
          aria-labelledby="line-height-label"
          min={1.4}
          max={2}
          step={0.05}
          value={preferences.lineHeight}
          onChange={(_, value) => update({ lineHeight: numberValue(value) })}
        />
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Tradução
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 1 }}>
          Onde mostrar o resultado ao tocar ou selecionar um trecho.
        </Typography>
        <RadioGroup
          value={preferences.translationPlacement}
          onChange={(event) =>
            update({ translationPlacement: event.target.value as TranslationPlacement })
          }
        >
          {translationPlacements.map((placement) => (
            <FormControlLabel
              key={placement}
              value={placement}
              control={<Radio />}
              label={placementLabels[placement]}
            />
          ))}
        </RadioGroup>
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Meta diária
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 1 }}>
          Enche a barra de progresso na página inicial. Você também pode mudar isso ali.
        </Typography>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <Select
            value={preferences.readingGoalMinutes}
            aria-label="Meta diária"
            onChange={(event) => update({ readingGoalMinutes: Number(event.target.value) })}
          >
            {readingGoalMinuteOptions.map((minutes) => (
              <MenuItem key={minutes} value={minutes}>
                {formatReadingGoal(minutes)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Box>
        <Typography variant="h2">Brilho na leitura</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 1 }}>
          Direita aumenta o brilho e esquerda escurece a tela. O mesmo controle fica no menu ⋮ do leitor.
        </Typography>
        <Typography id="brightness-label">
          Brilho: {100 - preferences.readingBrightness}%
        </Typography>
        <Slider
          aria-labelledby="brightness-label"
          min={0}
          max={100}
          value={100 - preferences.readingBrightness}
          onChange={(_, value) => update({ readingBrightness: 100 - numberValue(value) })}
        />
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Tradução da página
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 1 }}>
          Padrão ao traduzir o trecho inteiro no leitor.
        </Typography>
        <RadioGroup
          value={preferences.pageTranslationMode}
          onChange={(event) =>
            update({ pageTranslationMode: event.target.value as PageTranslationMode })
          }
        >
          {pageTranslationModes.map((mode) => (
            <FormControlLabel
              key={mode}
              value={mode}
              control={<Radio />}
              label={pageTranslationLabels[mode]}
            />
          ))}
        </RadioGroup>
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Régua de leitura
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 1 }}>
          Ajuda a não perder a linha. No leitor, o ícone de régua também alterna o modo.
        </Typography>
        <RadioGroup
          value={preferences.readingRuler}
          onChange={(event) => update({ readingRuler: event.target.value as ReadingRulerMode })}
        >
          {readingRulerModes.map((mode) => (
            <FormControlLabel
              key={mode}
              value={mode}
              control={<Radio />}
              label={rulerLabels[mode]}
            />
          ))}
        </RadioGroup>
        {preferences.readingRuler !== 'off' && (
          <>
            <Typography color="text.secondary" sx={{ mt: 1.5, mb: 1 }}>
              Como arrastar a régua
            </Typography>
            <RadioGroup
              value={preferences.readingRulerHandle}
              onChange={(event) =>
                update({ readingRulerHandle: event.target.value as ReadingRulerHandle })
              }
            >
              {readingRulerHandles.map((handle) => (
                <FormControlLabel
                  key={handle}
                  value={handle}
                  control={<Radio />}
                  label={rulerHandleLabels[handle]}
                />
              ))}
            </RadioGroup>
          </>
        )}
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Áudio
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 1 }}>
          Enquanto a voz lê o capítulo, como destacar o texto.
        </Typography>
        <RadioGroup
          value={preferences.ttsFollowMode}
          onChange={(event) => update({ ttsFollowMode: event.target.value as TtsFollowMode })}
          sx={{ mb: 1.5 }}
        >
          {ttsFollowModes.map((mode) => (
            <FormControlLabel
              key={mode}
              value={mode}
              control={<Radio />}
              label={ttsFollowLabels[mode]}
            />
          ))}
        </RadioGroup>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          No modo completo, vozes locais em inglês costumam sincronizar melhor. Na voz online o Google
          não envia o tempo de cada palavra — o app estima pelo áudio.
        </Typography>
        <Typography id="rate-label">Velocidade: {preferences.speechRate}x</Typography>
        <Slider
          aria-labelledby="rate-label"
          min={speechRates[0]}
          max={speechRates[speechRates.length - 1]}
          step={null}
          marks={speechRates.map((value) => ({ value, label: String(value) }))}
          value={preferences.speechRate}
          onChange={(_, value) => update({ speechRate: numberValue(value) })}
        />
        <Typography component="label" htmlFor="voice" sx={{ display: 'block', mb: 0.5, mt: 1 }}>
          Voz em inglês
        </Typography>
        <Box
          id="voice"
          component="select"
          value={preferences.voiceURI}
          onChange={(event) => update({ voiceURI: event.target.value })}
          sx={{ minHeight: 44, width: '100%', borderRadius: 1, px: 1, border: '1px solid rgba(26,31,28,0.2)', background: '#fff' }}
        >
          <option value="">
            {voices.length > 0 ? 'Melhor voz local em inglês' : ONLINE_ENGLISH_VOICE_LABEL}
          </option>
          <option value={ONLINE_ENGLISH_VOICE_URI}>{ONLINE_ENGLISH_VOICE_LABEL}</option>
          <option value={ONLINE_READING_VOICE_URI}>{ONLINE_READING_VOICE_LABEL}</option>
          {voices.map((voice) => (
            <option key={voice.voiceURI} value={voice.voiceURI}>
              {voice.name} ({voice.lang})
            </option>
          ))}
        </Box>
        {voices.length === 0 ? (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            Seu Windows não tem voz em inglês instalada. Use a americana ou a britânica online (precisa de
            internet). O trecho ouvido é enviado ao Google Translate TTS.
          </Alert>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {voices.length} voz(es) locais em inglês. Online: americana (en-US) e britânica (en-GB) para
            leitura. Vozes neurais locais (Aria, Jenny, Guy…) também soam bem como narração.
          </Typography>
        )}
      </Box>

      <Box>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Privacidade
        </Typography>
        <Typography color="text.secondary">
          Os arquivos ficam no navegador deste aparelho. A frase/palavra traduzida é enviada ao Google Translate
          (e às vezes ao MyMemory, para significados alternativos). Se não houver voz inglesa no Windows, o áudio
          usa o Google Translate TTS. PDF escaneado, só com imagem, não tem texto para selecionar ou ouvir.
        </Typography>
      </Box>
    </Box>
  )
}

function numberValue(value: number | number[]): number {
  return Array.isArray(value) ? value[0] ?? 0 : value
}
