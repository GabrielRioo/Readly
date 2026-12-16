import type { VocabularyRecord } from '../../types/vocabulary.ts'

/** Words and their translations, one pair per line, without the book sentence. */
export function downloadVocabulary(entries: VocabularyRecord[]) {
  const seen = new Set<string>()
  const lines: string[] = []
  const sorted = [...entries].sort((a, b) => a.source.localeCompare(b.source, 'en') || a.translation.localeCompare(b.translation, 'pt'))
  for (const entry of sorted) {
    const source = entry.source.replace(/\s+/g, ' ').trim()
    const translation = entry.translation.replace(/\s+/g, ' ').trim()
    if (!source || !translation) continue
    const key = `${source}\n${translation}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    lines.push(`${source} — ${translation}`)
  }

  const blob = new Blob([`\uFEFF${lines.join('\n')}\n`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'vocabulario.txt'
  link.click()
  URL.revokeObjectURL(url)
}
