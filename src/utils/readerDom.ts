const LOOKUP_ATTR = 'data-reader-lookup'
const BOOKMARK_ATTR = 'data-reader-bookmark'
const VOCAB_ATTR = 'data-reader-vocab'
const VOCAB_ID_ATTR = 'data-vocab-id'

export interface TextSpanLocation {
  startOffset: number
  length: number
  quote: string
}

export interface VocabularyMarkInput {
  id: string
  startOffset: number
  length: number
}

export function highlightSelectionIn(root: HTMLElement): boolean {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return false
  const range = selection.getRangeAt(0)
  return highlightRangeIn(root, range)
}

export function highlightRangeIn(root: HTMLElement, range: Range): boolean {
  clearLookupHighlight(root)
  if (!root.contains(range.commonAncestorContainer)) return false

  const marks = wrapRangeInPlace(range, () => {
    const mark = document.createElement('mark')
    mark.className = 'reader-lookup-mark'
    mark.setAttribute(LOOKUP_ATTR, '1')
    return mark
  })

  window.getSelection()?.removeAllRanges()
  return marks.length > 0
}

export function clearLookupHighlight(root: HTMLElement | null): void {
  if (!root) return
  unwrapMarks(root, `mark[${LOOKUP_ATTR}]`)
}

export function clearBookmarkMark(root: HTMLElement | null): void {
  if (!root) return
  unwrapMarks(root, `mark[${BOOKMARK_ATTR}]`)
}

export function clearVocabularyMarks(root: HTMLElement | null): void {
  if (!root) return
  unwrapMarks(root, `mark[${VOCAB_ATTR}]`)
}

export function getLookupMarkLocation(root: HTMLElement): TextSpanLocation | null {
  const marks = [...root.querySelectorAll<HTMLElement>(`mark[${LOOKUP_ATTR}]`)]
  if (marks.length === 0) return null
  return locationFromMarks(root, marks)
}

export function getLookupMarkRect(root: HTMLElement): DOMRect | null {
  const marks = [...root.querySelectorAll<HTMLElement>(`mark[${LOOKUP_ATTR}]`)]
  if (marks.length === 0) return null

  let top = Number.POSITIVE_INFINITY
  let left = Number.POSITIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY

  for (const mark of marks) {
    const rect = mark.getBoundingClientRect()
    top = Math.min(top, rect.top)
    left = Math.min(left, rect.left)
    bottom = Math.max(bottom, rect.bottom)
    right = Math.max(right, rect.right)
  }

  if (!Number.isFinite(top) || !Number.isFinite(left)) return null
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
}

/** Sentence that contains the current lookup highlight, used for contextual word translation. */
export function sentenceAroundLookup(root: HTMLElement): string | null {
  const location = getLookupMarkLocation(root)
  if (!location) return null
  return sentenceAroundOffsets(root, location.startOffset, location.length)
}

/** Sentence around a saved vocabulary mark (for re-opening context). */
export function sentenceAroundVocabulary(root: HTMLElement, entryId: string): string | null {
  const mark = root.querySelector<HTMLElement>(`mark[${VOCAB_ID_ATTR}="${CSS.escape(entryId)}"]`)
  if (!mark) return null
  const startOffset = textOffsetOf(root, mark)
  if (startOffset < 0) return null
  const length = mark.textContent?.length ?? 0
  if (length <= 0) return null
  return sentenceAroundOffsets(root, startOffset, length)
}

export interface SentenceWindow {
  sentence: string | null
  before?: string
  after?: string
}

/** Sentence under the lookup highlight, plus the sentences beside it. */
export function sentenceWindowAroundLookup(root: HTMLElement): SentenceWindow {
  const location = getLookupMarkLocation(root)
  if (!location) return { sentence: null }
  return sentenceWindowAroundOffsets(root, location.startOffset, location.length)
}

/** Sentence around a saved vocabulary mark, plus the sentences beside it. */
export function sentenceWindowAroundVocabulary(root: HTMLElement, entryId: string): SentenceWindow {
  const mark = root.querySelector<HTMLElement>(`mark[${VOCAB_ID_ATTR}="${CSS.escape(entryId)}"]`)
  if (!mark) return { sentence: null }
  const startOffset = textOffsetOf(root, mark)
  if (startOffset < 0) return { sentence: null }
  const length = mark.textContent?.length ?? 0
  if (length <= 0) return { sentence: null }
  return sentenceWindowAroundOffsets(root, startOffset, length)
}

export function sentenceAroundOffsets(
  root: HTMLElement,
  startOffset: number,
  length: number,
): string | null {
  return sentenceWindowAroundOffsets(root, startOffset, length).sentence
}

export function sentenceWindowAroundOffsets(
  root: HTMLElement,
  startOffset: number,
  length: number,
): SentenceWindow {
  const full = collectPlainText(root)
  const bounds = findSentenceBounds(full, startOffset, length)
  if (!bounds) return { sentence: null }

  const sentence = cleanSentence(full.slice(bounds.left, bounds.right))
  const beforeBounds = bounds.left > 0 ? previousSentenceBounds(full, bounds.left) : null
  const afterStart = skipWhitespace(full, bounds.right)
  const afterBounds = afterStart < full.length ? findSentenceBounds(full, afterStart, 1) : null
  const before = beforeBounds ? cleanSentence(full.slice(beforeBounds.left, beforeBounds.right)) : ''
  const after = afterBounds ? cleanSentence(full.slice(afterBounds.left, afterBounds.right)) : ''

  return {
    sentence,
    before: before && before !== sentence ? before : undefined,
    after: after && after !== sentence ? after : undefined,
  }
}

/** Plain text of the reader body (same offset space as vocabulary marks). */
export function readerPlainText(root: HTMLElement | null): string {
  if (!root) return ''
  return collectPlainText(root)
}

/** Client rects for a text span — used for karaoke overlay without mutating marks. */
export function rectsForTextSpan(
  root: HTMLElement,
  startOffset: number,
  length: number,
): DOMRect[] {
  if (length <= 0) return []
  const range = rangeFromOffsets(root, startOffset, startOffset + length)
  if (!range) return []
  return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
}

/**
 * Visual line (same painted row) that contains the given plain-text offset.
 * Used by the "line only" narration follow mode.
 */
export function textLineSpanAtOffset(
  root: HTMLElement,
  offset: number,
): { start: number; length: number } | null {
  const fullLength = collectPlainText(root).length
  if (fullLength <= 0) return null

  const focus = clampIndex(offset, 0, fullLength - 1)
  const focusTop = topAtOffset(root, focus)
  if (focusTop === null) return null

  let low = 0
  let high = focus
  while (low < high) {
    const mid = (low + high) >> 1
    const top = topAtOffset(root, mid)
    if (top !== null && Math.abs(top - focusTop) <= 1.5) high = mid
    else low = mid + 1
  }
  const start = low

  low = focus + 1
  high = fullLength
  while (low < high) {
    const mid = (low + high + 1) >> 1
    const top = topAtOffset(root, mid - 1)
    if (top !== null && Math.abs(top - focusTop) <= 1.5) low = mid
    else high = mid - 1
  }

  const length = Math.max(0, low - start)
  return length > 0 ? { start, length } : null
}

function topAtOffset(root: HTMLElement, offset: number): number | null {
  const fullLength = collectPlainText(root).length
  if (fullLength <= 0) return null
  const start = clampIndex(offset, 0, fullLength - 1)
  const end = Math.min(fullLength, start + 1)
  const range = rangeFromOffsets(root, start, end)
  if (!range) return null
  const rect = range.getBoundingClientRect()
  if (!rect || (rect.width <= 0 && rect.height <= 0)) return null
  return rect.top
}

export function promoteLookupToBookmark(root: HTMLElement): TextSpanLocation | null {
  const location = getLookupMarkLocation(root)
  if (!location) return null

  clearLookupHighlight(root)
  if (!applyBookmarkByOffset(root, location.startOffset, location.length)) return null
  return location
}

export function applyBookmarkByOffset(
  root: HTMLElement,
  startOffset: number,
  length: number,
): boolean {
  clearBookmarkMark(root)
  if (startOffset < 0 || length <= 0) return false

  const range = rangeFromOffsets(root, startOffset, startOffset + length)
  if (!range) return false

  const marks = wrapRangeInPlace(range, () => {
    const mark = document.createElement('mark')
    mark.className = 'reader-bookmark-mark'
    mark.setAttribute(BOOKMARK_ATTR, '1')
    return mark
  })

  return marks.length > 0
}

export function applyVocabularyMarks(root: HTMLElement, marks: VocabularyMarkInput[]): void {
  clearVocabularyMarks(root)
  const ordered = [...marks]
    .filter((mark) => mark.length > 0 && mark.startOffset >= 0)
    .sort((a, b) => b.startOffset - a.startOffset)

  for (const item of ordered) {
    const range = rangeFromOffsets(root, item.startOffset, item.startOffset + item.length)
    if (!range) continue

    wrapRangeInPlace(range, () => {
      const mark = document.createElement('mark')
      mark.className = 'reader-vocab-mark'
      mark.setAttribute(VOCAB_ATTR, '1')
      mark.setAttribute(VOCAB_ID_ATTR, item.id)
      mark.title = 'Palavra salva no vocabulário'
      return mark
    })
  }
}

export function scrollToBookmarkMark(scroller: HTMLElement, root: HTMLElement): void {
  const mark = root.querySelector<HTMLElement>(`mark[${BOOKMARK_ATTR}]`)
  if (!mark) return
  scrollMarkIntoView(scroller, mark)
}

export function scrollToVocabularyMark(
  scroller: HTMLElement,
  root: HTMLElement,
  entryId?: string,
): boolean {
  const mark = entryId
    ? root.querySelector<HTMLElement>(`mark[${VOCAB_ID_ATTR}="${CSS.escape(entryId)}"]`)
    : root.querySelector<HTMLElement>(`mark[${VOCAB_ATTR}]`)
  if (!mark) return false
  scrollMarkIntoView(scroller, mark)
  return true
}

export function vocabularyIdFromTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const mark = target.closest(`mark[${VOCAB_ATTR}]`)
  if (!(mark instanceof HTMLElement)) return null
  return mark.getAttribute(VOCAB_ID_ATTR)
}

export function getVocabularyMarkRect(root: HTMLElement, entryId: string): DOMRect | null {
  const mark = root.querySelector<HTMLElement>(`mark[${VOCAB_ID_ATTR}="${CSS.escape(entryId)}"]`)
  if (!mark) return null
  return mark.getBoundingClientRect()
}

function scrollMarkIntoView(scroller: HTMLElement, mark: HTMLElement, behavior: ScrollBehavior = 'smooth'): void {
  const scrollerTop = scroller.getBoundingClientRect().top
  const markTop = mark.getBoundingClientRect().top
  const nextTop = scroller.scrollTop + (markTop - scrollerTop - 24)
  if (behavior === 'smooth') {
    scroller.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' })
  } else {
    scroller.scrollTop = Math.max(0, nextTop)
  }
}

/** Scroll range of the text, ignoring the blank tail that lets the last lines rise. */
export function readerContentScrollMax(scroller: HTMLElement): number {
  const spacer = scroller.querySelector<HTMLElement>('.reader-end-spacer')
  const spacerHeight = spacer?.offsetHeight ?? 0
  return Math.max(0, scroller.scrollHeight - scroller.clientHeight - spacerHeight)
}

export function readerScrollRatio(scroller: HTMLElement): number {
  const max = readerContentScrollMax(scroller)
  if (max <= 0) return 1
  return Math.min(1, Math.max(0, scroller.scrollTop / max))
}

export function scrollToRatio(scroller: HTMLElement, ratio: number, behavior: ScrollBehavior = 'smooth'): void {
  const max = readerContentScrollMax(scroller)
  const top = max > 0 ? max * clampRatio(ratio) : 0
  if (behavior === 'smooth') scroller.scrollTo({ top, behavior: 'smooth' })
  else scroller.scrollTop = top
}

function clampRatio(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function isPointOverReaderText(root: HTMLElement, clientX: number): boolean {
  const column = root.classList.contains('reader-html')
    ? root
    : root.querySelector<HTMLElement>('.reader-html')
  if (!column) return false
  const rect = column.getBoundingClientRect()
  const pad = 6
  return clientX >= rect.left - pad && clientX <= rect.right + pad
}

export function extractParagraphTexts(root: HTMLElement): string[] {
  const blocks = [...root.querySelectorAll<HTMLElement>('p, h1, h2, h3, h4, li, blockquote')]
  if (blocks.length === 0) {
    const plain = collectPlainText(root).replace(/\s+/g, ' ').trim()
    return plain ? [plain] : []
  }
  return blocks
    .map((node) => paragraphPlainText(node))
    .filter(Boolean)
}

function paragraphPlainText(node: HTMLElement): string {
  const clone = node.cloneNode(true) as HTMLElement
  clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  return (clone.textContent ?? '').replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Sentences inside a paragraph, keeping the original reading order. */
export function splitIntoSentences(paragraph: string): string[] {
  const flat = paragraph.replace(/\s+/g, ' ').trim()
  if (!flat) return []
  const parts = flat.split(/(?<=[.!?…])\s+(?=["“”']?[A-ZÀ-ÖØ-Þ])/u)
  const sentences = parts.map((part) => part.trim()).filter(Boolean)
  return sentences.length > 0 ? sentences : [flat]
}

function collectPlainText(root: HTMLElement): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let text = ''
  let node: Node | null
  while ((node = walker.nextNode())) {
    text += node.textContent ?? ''
  }
  return text
}

function isSentenceBoundary(char: string): boolean {
  return /[.!?…]/.test(char)
}

function cleanSentence(value: string): string | null {
  const sentence = value.replace(/\s+/g, ' ').trim()
  return sentence || null
}

function skipWhitespace(value: string, index: number): number {
  let cursor = index
  while (cursor < value.length && /\s/.test(value[cursor] ?? '')) cursor += 1
  return cursor
}

/** The sentence that ends before `sentenceLeft`. Probing the space after its period would skip into the next one. */
function previousSentenceBounds(
  full: string,
  sentenceLeft: number,
): { left: number; right: number } | null {
  let cursor = sentenceLeft
  while (cursor > 0 && /\s/.test(full[cursor - 1] ?? '')) cursor -= 1
  if (cursor > 0 && isSentenceBoundary(full[cursor - 1] ?? '')) cursor -= 1
  if (cursor <= 0) return null
  return findSentenceBounds(full, cursor - 1, 1)
}

function findSentenceBounds(
  full: string,
  startOffset: number,
  length: number,
): { left: number; right: number } | null {
  if (!full) return null
  const start = clampIndex(startOffset, 0, full.length)
  const end = clampIndex(start + length, start, full.length)
  if (start >= end || start >= full.length) return null

  let left = start
  while (left > 0 && !isSentenceBoundary(full[left - 1] ?? '')) left -= 1
  while (left < end && /\s/.test(full[left] ?? '')) left += 1

  let right = end
  while (right < full.length && !isSentenceBoundary(full[right] ?? '')) right += 1
  if (right < full.length && isSentenceBoundary(full[right] ?? '')) right += 1
  if (left >= right) return null
  return { left, right }
}

function clampIndex(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function locationFromMarks(root: HTMLElement, marks: HTMLElement[]): TextSpanLocation | null {
  const first = marks[0]
  if (!first) return null

  const startOffset = textOffsetOf(root, first)
  if (startOffset < 0) return null

  const last = marks[marks.length - 1]!
  const lastStart = textOffsetOf(root, last)
  if (lastStart < 0) return null

  const endOffset = lastStart + (last.textContent?.length ?? 0)
  const length = endOffset - startOffset
  if (length <= 0) return null

  const quote = marks
    .map((mark) => mark.textContent ?? '')
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  if (!quote) return null

  return { startOffset, length, quote }
}

function unwrapMarks(root: HTMLElement, selector: string): void {
  root.querySelectorAll(selector).forEach((mark) => {
    const parent = mark.parentNode
    if (!parent) return
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark)
    parent.removeChild(mark)
    parent.normalize()
  })
}

function textOffsetOf(root: HTMLElement, target: Node): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let offset = 0
  let node: Node | null
  while ((node = walker.nextNode())) {
    if (target === node || (target.nodeType === Node.ELEMENT_NODE && target.contains(node))) {
      return offset
    }
    offset += node.textContent?.length ?? 0
  }
  return -1
}

function rangeFromOffsets(root: HTMLElement, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let offset = 0
  let startNode: Text | null = null
  let startOffset = 0
  let endNode: Text | null = null
  let endOffset = 0
  let node: Node | null

  while ((node = walker.nextNode())) {
    const text = node as Text
    const length = text.data.length
    const next = offset + length

    if (!startNode && start >= offset && start <= next) {
      startNode = text
      startOffset = start - offset
    }
    if (!endNode && end >= offset && end <= next) {
      endNode = text
      endOffset = end - offset
      break
    }

    offset = next
  }

  if (!startNode || !endNode) return null
  const range = document.createRange()
  range.setStart(startNode, startOffset)
  range.setEnd(endNode, endOffset)
  return range
}

/**
 * Wrap each intersecting text node in place. Avoids surroundContents/extractContents,
 * which can pull text out of a block when the selection starts at an element boundary
 * (common on mobile at the start of a paragraph).
 */
function wrapRangeInPlace(range: Range, createMark: () => HTMLElement): HTMLElement[] {
  if (range.collapsed) return []

  const segments = textSegmentsInRange(range)
  if (segments.length === 0) return []

  const marks: HTMLElement[] = []

  // Walk backwards so earlier splitText calls do not invalidate later node references.
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index]!
    let text = segment.node
    let from = segment.start
    let to = segment.end

    if (from >= to) continue

    if (to < text.length) text.splitText(to)
    if (from > 0) {
      text = text.splitText(from)
    }

    const parent = text.parentNode
    if (!parent) continue

    const mark = createMark()
    parent.insertBefore(mark, text)
    mark.appendChild(text)
    marks.unshift(mark)
  }

  return marks
}

interface TextSegment {
  node: Text
  start: number
  end: number
}

function textSegmentsInRange(range: Range): TextSegment[] {
  const root = range.commonAncestorContainer
  const walkerRoot = root.nodeType === Node.TEXT_NODE ? root.parentNode : root
  if (!walkerRoot) return []

  const segments: TextSegment[] = []
  const walker = document.createTreeWalker(walkerRoot, NodeFilter.SHOW_TEXT)
  let node: Node | null

  while ((node = walker.nextNode())) {
    const text = node as Text
    if (!intersectsRange(text, range)) continue

    const start = text === range.startContainer ? range.startOffset : 0
    const end = text === range.endContainer ? range.endOffset : text.length
    if (start >= end) continue
    segments.push({ node: text, start, end })
  }

  return segments
}

function intersectsRange(node: Text, range: Range): boolean {
  const nodeRange = document.createRange()
  nodeRange.selectNodeContents(node)
  return (
    range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0 &&
    range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0
  )
}
