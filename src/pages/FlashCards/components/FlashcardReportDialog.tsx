import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material'
import { useEffect, useState } from 'react'

export function FlashcardReportDialog({
  open,
  source,
  translation,
  onClose,
  onSave,
  onRemove,
}: {
  open: boolean
  source: string
  translation: string
  onClose: () => void
  onSave: (translation: string) => void
  onRemove: () => void
}) {
  const [draft, setDraft] = useState(translation)

  useEffect(() => {
    if (open) setDraft(translation)
  }, [open, translation])

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Ajustar tradução</DialogTitle>
      <DialogContent>
        <TextField
          margin="dense"
          fullWidth
          label="Palavra em inglês"
          value={source}
          disabled
          slotProps={{ input: { readOnly: true } }}
        />
        <TextField
          margin="dense"
          fullWidth
          label="Tradução"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button color="error" onClick={onRemove}>
          Remover
        </Button>
        <Button onClick={onClose}>Cancelar</Button>
        <Button
          variant="contained"
          disabled={!draft.trim()}
          onClick={() => onSave(draft.trim())}
        >
          Salvar ajuste
        </Button>
      </DialogActions>
    </Dialog>
  )
}