import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'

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
  options: string[]
  error: string | null
  onClose: () => void
  onChoose: (translation: string) => void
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
            A checagem confirma esta tradução neste contexto.
          </Typography>
        )}
        {status === 'ready' && options.length > 0 && (
          <Typography sx={{ mt: 2, lineHeight: 1.5 }}>
            Há outra leitura possível neste contexto. Quer trocar ou manter a atual?
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, pb: 2 }}>
        {status === 'ready' &&
          options.map((option) => (
            <Button key={option} variant="outlined" onClick={() => onChoose(option)}>
              Usar “{option}”
            </Button>
          ))}
        <Button onClick={onClose}>{status === 'ready' && options.length > 0 ? 'Manter a atual' : 'Fechar'}</Button>
      </DialogActions>
    </Dialog>
  )
}
