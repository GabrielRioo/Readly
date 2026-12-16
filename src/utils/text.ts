export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
  return base || 'Sem título'
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatPercent(progress: number): string {
  return `${Math.round(clamp(progress, 0, 1) * 100)}%`
}

/** Matches the percent shown in the library, so 99.5% still counts as finished. */
export function isBookFinished(progress: number): boolean {
  return Math.round(clamp(progress, 0, 1) * 100) >= 100
}

export function readingProgress(sectionCount: number, sectionIndex: number, scrollRatio: number): number {
  if (sectionCount <= 0) return 0
  const ratio = clamp(scrollRatio, 0, 1)
  const index = clamp(sectionIndex, 0, sectionCount - 1)
  const value = sectionCount === 1 ? ratio : (index + ratio) / sectionCount
  return clamp(value, 0, 1)
}

export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function plainTextToHtml(text: string): string {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)

  if (blocks.length === 0) {
    return '<p>Este trecho não tem texto selecionável.</p>'
  }

  return blocks
    .map((block) => `<p>${escapeHtml(block).replaceAll('\n', '<br />')}</p>`)
    .join('')
}

export function htmlToPlainText(html: string): string {
  const documentNode = new DOMParser().parseFromString(html, 'text/html')
  return (documentNode.body.textContent ?? '').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim()
}

export function selectedTextWithin(root: HTMLElement): string {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return ''
  const anchor = selection.anchorNode
  const focus = selection.focusNode
  if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus)) return ''
  return selection.toString().replace(/\s+/g, ' ').trim()
}

const WORD_CHAR = /[A-Za-z\u00C0-\u024F'’-]/

export function wordAtPoint(x: number, y: number, root: HTMLElement): string | null {
  const bounds = wordBoundsAtPoint(x, y, root)
  if (!bounds) return null
  return bounds.word
}

export function wordRangeAtPoint(x: number, y: number, root: HTMLElement): Range | null {
  const bounds = wordBoundsAtPoint(x, y, root)
  if (!bounds) return null
  const range = document.createRange()
  range.setStart(bounds.node, bounds.start)
  range.setEnd(bounds.node, bounds.end)
  return range
}

function wordBoundsAtPoint(
  x: number,
  y: number,
  root: HTMLElement,
): { node: Text; start: number; end: number; word: string } | null {
  const position = caretAtPoint(x, y)
  if (!position || !root.contains(position.node) || position.node.nodeType !== Node.TEXT_NODE) return null
  if (!(position.node instanceof Text)) return null

  const text = position.node.textContent ?? ''
  let start = position.offset
  let end = position.offset
  if (start > 0 && !WORD_CHAR.test(text[start] ?? '') && WORD_CHAR.test(text[start - 1] ?? '')) {
    start -= 1
    end -= 1
  }
  if (!WORD_CHAR.test(text[start] ?? '') && !WORD_CHAR.test(text[end] ?? '')) return null

  while (start > 0 && WORD_CHAR.test(text[start - 1] ?? '')) start -= 1
  while (end < text.length && WORD_CHAR.test(text[end] ?? '')) end += 1
  while (start < end && !/[A-Za-z]/.test(text[start] ?? '')) start += 1
  while (end > start && !/[A-Za-z]/.test(text[end - 1] ?? '')) end -= 1

  const word = text.slice(start, end)
  if (!/[A-Za-z]/.test(word)) return null
  if (!pointIsOnWord(position.node, start, end, x, y)) return null
  return { node: position.node, start, end, word }
}

/** The caret API snaps to the nearest glyph, including from the page margin. */
const WORD_HIT_PAD = 2

function pointIsOnWord(node: Text, start: number, end: number, x: number, y: number): boolean {
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  for (const rect of range.getClientRects()) {
    if (rect.width <= 0 || rect.height <= 0) continue
    const onX = x >= rect.left - WORD_HIT_PAD && x <= rect.right + WORD_HIT_PAD
    const onY = y >= rect.top - WORD_HIT_PAD && y <= rect.bottom + WORD_HIT_PAD
    if (onX && onY) return true
  }
  return false
}

function caretAtPoint(x: number, y: number): { node: Node; offset: number } | null {
  const documentWithCaret = document as Document & {
    caretPositionFromPoint?: (pointX: number, pointY: number) => { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?: (pointX: number, pointY: number) => Range | null
  }

  if (documentWithCaret.caretPositionFromPoint) {
    const position = documentWithCaret.caretPositionFromPoint(x, y)
    if (!position) return null
    return { node: position.offsetNode, offset: position.offset }
  }

  const range = documentWithCaret.caretRangeFromPoint?.(x, y)
  if (!range) return null
  return { node: range.startContainer, offset: range.startOffset }
}
