import CloseIcon from '@mui/icons-material/Close'
import {
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material'
import type { ReactNode } from 'react'

export function FlashCardsHelpDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 6 }}>
        Como funcionam os FlashCards
        <IconButton
          aria-label="Fechar"
          onClick={onClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2, pb: 3 }}>
        <Typography sx={{ lineHeight: 1.55 }}>
          Os cards vêm das palavras e frases que você salvou no vocabulário. A ideia é a{' '}
          <strong>repetição espaçada</strong> (método SM-2, o mesmo princípio do Anki): você vê de
          novo cada item no momento em que está quase esquecendo — assim a memória fica mais forte
          com menos tempo de estudo.
        </Typography>

        <Section title="Como estudar">
          <Typography component="ol" sx={{ m: 0, pl: 2.5, lineHeight: 1.55, display: 'grid', gap: 0.75 }}>
            <li>Leia o inglês no frente do card e tente lembrar o significado.</li>
            <li>Toque no card (ou em “Mostrar resposta”) para conferir.</li>
            <li>Escolha quão fácil foi lembrar — isso define quando o card volta.</li>
          </Typography>
        </Section>

        <Section title="O que cada botão faz">
          <Box component="ul" sx={{ m: 0, pl: 2.5, lineHeight: 1.55, display: 'grid', gap: 0.85 }}>
            <li>
              <strong>Errei</strong> — não lembrou. O card volta em cerca de 10 minutos nesta sessão.
            </li>
            <li>
              <strong>Difícil</strong> — lembrou com esforço. Intervalo curto; o fator de facilidade
              cai um pouco.
            </li>
            <li>
              <strong>Bem</strong> — lembrou direito. Intervalo normal (1 dia → alguns dias → semanas).
            </li>
            <li>
              <strong>Fácil</strong> — saiu na hora. Intervalo maior; o card demora mais para voltar.
            </li>
          </Box>
        </Section>

        <Section title="Fila e números">
          <Typography sx={{ lineHeight: 1.55 }}>
            <strong>Na fila</strong> são os cards vencidos para hoje. <strong>Aprendendo</strong> ainda
            não passaram da primeira revisão boa. <strong>Total</strong> é tudo que está no
            vocabulário. Quando a fila zera, a sessão termina — volte depois para os próximos.
          </Typography>
        </Section>

        <Section title="Dica">
          <Typography sx={{ lineHeight: 1.55 }}>
            Se o card tiver contexto do livro, use a frase para lembrar o sentido certo. Dá para ouvir
            a palavra e abrir o trecho no livro pelo botão abaixo do card.
          </Typography>
        </Section>
      </DialogContent>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="h2" sx={{ mb: 0.75, fontSize: '1.05rem' }}>
        {title}
      </Typography>
      {children}
    </Box>
  )
}
