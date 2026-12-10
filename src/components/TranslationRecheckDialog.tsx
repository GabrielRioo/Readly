import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import type { RecheckOption } from '../services/translationService.ts'

export function TranslationRecheckDialog({
  open,
  source,
  current,
  status,
  options,
  error,
  onClose,
  onChoose,
}: {
  open: boolean
  source: string
  current: string
  status: 'loading' | 'ready' | 'error'
  options: RecheckOption[]
  error: string | null
  onClose: () => void
  onChoose: (option: RecheckOption) => void
}) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Checar tradução</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {source}
        </Typography>
        <Typography sx={{ mt: 1, fontWeight: 650 }}>{current}</Typography>
        {status === 'loading' && (
          <Typography sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2 }}>
            <CircularProgress size={18} />
            Conferindo no contexto…
          </Typography>
        )}
        {status === 'error' && (
          <Typography color="error" sx={{ mt: 2 }}>
            {error}
          </Typography>
        )}
        {status === 'ready' && options.length === 0 && (
          <Typography sx={{ mt: 2, lineHeight: 1.5 }}>
            Não encontrei outra tradução diferente desta.
          </Typography>
        )}
        {status === 'ready' && options.length > 0 && (
          <Typography sx={{ mt: 2, lineHeight: 1.5 }}>
            Encontrei outra leitura. Quer trocar ou manter a atual?
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ flexDirection: 'column', alignItems: 'stretch', gap: 1, px: 3, pb: 2 }}>
        {status === 'ready' &&
          options.map((option) => (
            <Button
              key={`${option.kind}:${option.text}`}
              variant="outlined"
              onClick={() => onChoose(option)}
              sx={{ textTransform: 'none', justifyContent: 'flex-start', textAlign: 'left' }}
            >
              {option.kind === 'sentence' ? `Frase: “${option.text}”` : `Usar “${option.text}”`}
            </Button>
          ))}
        <Button onClick={onClose}>{status === 'ready' && options.length > 0 ? 'Manter a atual' : 'Fechar'}</Button>
      </DialogActions>
    </Dialog>
  )
}
