import { db } from './db.ts'

const MAX_CHARS = 500
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get'
const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single'
const MAX_MEANINGS = 5
const MAX_ALTERNATIVE_MEANINGS = 2
const MAX_CONTEXT_WORDS = 6
const MAX_CONTEXT_CHARS = 80
const SINGLE_WORD = /^[A-Za-z\u00C0-\u024F]+(?:['’-][A-Za-z\u00C0-\u024F]+)*$/
const MARK_OPEN = '⟦'
const MARK_CLOSE = '⟧'
const MARK_IN_RESULT = /⟦\s*([\s\S]*?)\s*⟧|\[\s*([\s\S]*?)\s*\]|«\s*([\s\S]*?)\s*»/g
export interface TranslationResult {
  /** Word/phrase meaning in context, or full selection translation. */
  translation: string
  /** Alternative meanings (excluding the contextual one). */
  meanings: string[]
  /** Full sentence translation when a short lookup used sentence context. */
  sentenceTranslation?: string
}

export interface TranslateOptions {
  /** Surrounding sentence used to disambiguate a short word/phrase. */
  context?: string
  /** Following sentence. Narrative context avoids literal calques such as sign in → login. */
  after?: string
  /** Skip the local cache and do not write the result back. Used by a manual recheck. */
  fresh?: boolean
}

export interface RecheckResult {
  /** Other readings for this text in context, excluding the one the reader already has. */
  options: string[]
}

export async function translateToPortuguese(
  source: string,
  options?: TranslateOptions,
): Promise<TranslationResult> {
  const text = source.replace(/\s+/g, ' ').trim()
  if (!text) throw new Error('Nada para traduzir.')
  if (text.length > MAX_CHARS) {
    throw new Error('Selecione um trecho de até 500 caracteres.')
  }

  const context = normalizeContext(options?.context, text)
  const after = normalizeNeighbor(options?.after, text)
  const key = cacheKey(text, context, after)
  if (!options?.fresh) {
    const cached = await db.translations.get(key)
    if (cached) {
      return {
        translation: cached.translation,
        meanings: cached.meanings ?? [],
        sentenceTranslation: cached.sentenceTranslation,
      }
    }
  }

  const result =
    context && shouldUseSentenceContext(text)
      ? await requestContextualTranslation(text, context, after)
      : await requestPlainTranslation(text, after)

  if (!options?.fresh) {
    await db.translations.put({
      key,
      translation: result.translation,
      meanings: result.meanings,
      sentenceTranslation: result.sentenceTranslation,
      createdAt: Date.now(),
    })
  }
  return result
}

/** Asks for another reading of the same text. Empty options means the current one still fits. */
export async function recheckTranslation(input: {
  text: string
  current: string
  context?: string
  after?: string
}): Promise<RecheckResult> {
  const current = input.current.replace(/\s+/g, ' ').trim()
  const result = await translateToPortuguese(input.text, {
    context: input.context,
    after: input.after,
    fresh: true,
  })
  const options: string[] = []
  pushDistinct(options, result.translation, current)
  for (const meaning of result.meanings) pushDistinct(options, meaning, current)
  return { options: options.slice(0, 3) }
}

/** Stores a translation the reader chose, so the next lookup keeps it. */
export async function rememberTranslation(
  source: string,
  translation: string,
  options?: TranslateOptions,
): Promise<void> {
  const text = source.replace(/\s+/g, ' ').trim()
  const chosen = translation.replace(/\s+/g, ' ').trim()
  if (!text || !chosen) return
  const context = normalizeContext(options?.context, text)
  const after = normalizeNeighbor(options?.after, text)
  const key = cacheKey(text, context, after)
  const existing = await db.translations.get(key)
  await db.translations.put({
    key,
    translation: chosen,
    meanings: (existing?.meanings ?? []).filter((meaning) => !sameMeaning(meaning, chosen)),
    sentenceTranslation: existing?.sentenceTranslation,
    createdAt: Date.now(),
  })
}

export function isSingleWord(text: string): boolean {
  return SINGLE_WORD.test(text.trim())
}

/** Short selections get sentence context; long passages are translated as-is. */
export function shouldUseSentenceContext(text: string): boolean {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return false
  if (normalized.length > MAX_CONTEXT_CHARS) return false
  const words = normalized.split(/\s+/).filter(Boolean)
  return words.length > 0 && words.length <= MAX_CONTEXT_WORDS
}

const PAGE_CHUNK_CHARS = 450

/** Translates long plain text in sentence-sized chunks. */
export async function translateLongText(source: string): Promise<string> {
  const text = source.replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const chunks = splitTranslationChunks(text, PAGE_CHUNK_CHARS)
  const parts: string[] = []
  for (const chunk of chunks) {
    const result = await translateToPortuguese(chunk)
    parts.push(result.translation)
  }
  return parts.join(' ')
}

/** Parallel English + Portuguese blocks per paragraph. */
export async function translateParagraphs(
  paragraphs: string[],
): Promise<Array<{ original: string; translation: string }>> {
  const out: Array<{ original: string; translation: string }> = []
  for (const paragraph of paragraphs) {
    const original = paragraph.replace(/\s+/g, ' ').trim()
    if (!original) continue
    const translation = await translateLongText(original)
    out.push({ original, translation })
  }
  return out
}

function splitTranslationChunks(text: string, limit: number): string[] {
  if (text.length <= limit) return [text]
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [text]
  const chunks: string[] = []
  let current = ''
  for (const sentence of sentences) {
    const part = sentence.trim()
    if (!part) continue
    const next = current ? `${current} ${part}` : part
    if (next.length > limit && current) {
      chunks.push(current)
      current = part
    } else if (part.length > limit) {
      if (current) chunks.push(current)
      current = ''
      for (let i = 0; i < part.length; i += limit) {
        chunks.push(part.slice(i, i + limit))
      }
    } else {
      current = next
    }
  }
  if (current) chunks.push(current)
  return chunks
}

async function requestContextualTranslation(
  phrase: string,
  sentence: string,
  after?: string,
): Promise<TranslationResult> {
  const reduced = sentenceLeavingPhrase(sentence, phrase)
  const [sentenceResult, reducedResult, phraseResult, marked] = await Promise.all([
    after ? translateWithFollower(sentence, after) : translatePassage(sentence),
    reduced
      ? after
        ? translateWithFollower(reduced, after)
        : translatePassage(reduced)
      : Promise.resolve(null),
    fetchGoogle(phrase),
    markedPhraseInContext(phrase, sentence, after),
  ])

  const gloss = reducedResult
    ? glossFromDifference(sentenceResult.translation, reducedResult.translation)
    : null
  const primary = choosePhraseTranslation(
    phrase,
    sentenceResult.translation,
    marked,
    phraseResult.translation,
    gloss,
  )
  const pool = [...phraseResult.alternatives]
  if (gloss && fitsSelection(gloss, phrase)) pool.push(gloss)
  const meanings = collectAlternatives(pool, primary).filter((item) => fitsSelection(item, phrase))

  return {
    translation: primary,
    meanings,
    sentenceTranslation: sentenceResult.translation || undefined,
  }
}

async function requestPlainTranslation(text: string, after?: string): Promise<TranslationResult> {
  if (after) {
    const window = await translateWithFollower(text, after)
    return {
      translation: window.translation,
      meanings: collectAlternatives(window.alternatives, window.translation),
    }
  }

  const result = await fetchGoogle(text)
  if (!shouldUseSentenceContext(text)) {
    return { translation: result.translation, meanings: [] }
  }

  const alternatives = await fetchAlternativeMeanings(text, result.translation)
  return {
    translation: result.translation,
    meanings: collectAlternatives([...result.alternatives, ...alternatives], result.translation),
  }
}

async function translatePassage(text: string): Promise<{ translation: string; alternatives: string[] }> {
  return fetchGoogle(text)
}

/** Translates `text` together with the next sentence, then keeps only `text`. */
async function translateWithFollower(
  text: string,
  after: string,
): Promise<{ translation: string; alternatives: string[] }> {
  const window = `${text} ${after}`.replace(/\s+/g, ' ').trim()
  if (window.length > MAX_CHARS) {
    const plain = await fetchGoogle(text)
    return { translation: plain.translation, alternatives: [] }
  }

  const [full, tail] = await Promise.all([fetchGoogle(window), fetchGoogle(after)])
  const translation =
    stripSuffixTranslation(full.translation, tail.translation) ??
    (await markedWindowTranslation(text, after)) ??
    (await fetchGoogle(text)).translation

  const alternatives: string[] = []
  for (const candidate of full.alternatives) {
    const stripped = stripSuffixTranslation(candidate, tail.translation)
    if (!stripped || sameMeaning(stripped, translation)) continue
    if (alternatives.some((item) => sameMeaning(item, stripped))) continue
    alternatives.push(stripped)
  }
  return { translation, alternatives }
}

async function markedWindowTranslation(sentence: string, after: string): Promise<string | null> {
  const query = `${MARK_OPEN}${sentence}${MARK_CLOSE} ${after}`.replace(/\s+/g, ' ').trim()
  if (query.length > MAX_CHARS) return null
  const raw = await fetchGoogle(query)
  return extractMarkedTranslation(raw.translation)
}

async function markedPhraseInContext(
  phrase: string,
  sentence: string,
  after?: string,
): Promise<string | null> {
  const marked = markPhraseInSentence(phrase, sentence)
  if (!marked) return null
  const query = after ? `${marked.query} ${after}` : marked.query
  const raw = await fetchGoogle(query.length > MAX_CHARS ? marked.query : query)
  return extractMarkedTranslation(raw.translation)
}

/** The popup shows only the selection. A longer leftover from the sentence is not the gloss. */
function fitsSelection(candidate: string, source: string): boolean {
  const sourceWords = source.split(/\s+/).filter(Boolean).length
  const words = candidate.split(/\s+/).filter(Boolean)
  if (sourceWords === 0 || words.length === 0) return false
  if (words.length > Math.max(4, sourceWords * 2 + 1)) return false
  const content = contentStems(candidate).size
  const allowance = sourceWords === 1 ? sourceWords + 1 : sourceWords
  return content > 0 && content <= allowance
}

function choosePhraseTranslation(
  phrase: string,
  sentence: string,
  marked: string | null,
  plain: string,
  gloss: string | null,
): string {
  const sentenceStems = contentStems(sentence)
  const markedOk = marked && fitsSelection(marked, phrase) ? marked : null
  const plainOk = fitsSelection(plain, phrase) ? plain : null
  const glossOk = gloss && fitsSelection(gloss, phrase) ? gloss : null
  const hits = (value: string | null) => Boolean(value && overlapScore(value, sentenceStems) > 0)

  if (markedOk && hits(markedOk)) return markedOk

  const contextual = [glossOk, plainOk]
    .filter((item): item is string => Boolean(item && hits(item)))
    .sort((a, b) => a.split(/\s+/).length - b.split(/\s+/).length)
  if (contextual[0]) return contextual[0]
  if (markedOk) return markedOk
  if (plainOk) return plainOk
  return marked || plain
}

const googleMemo = new Map<string, Promise<{ translation: string; alternatives: string[] }>>()

function fetchGoogle(text: string): Promise<{ translation: string; alternatives: string[] }> {
  const hit = googleMemo.get(text)
  if (hit) return hit
  const pending = requestGoogle(text)
  googleMemo.set(text, pending)
  pending.catch(() => {
    if (googleMemo.get(text) === pending) googleMemo.delete(text)
  })
  return pending
}

async function requestGoogle(text: string): Promise<{ translation: string; alternatives: string[] }> {
  const configured = import.meta.env.VITE_TRANSLATION_API_URL?.trim()
  if (configured) {
    return { translation: await translateWithConfiguredEndpoint(configured, text), alternatives: [] }
  }

  const url = new URL(GOOGLE_ENDPOINT)
  url.searchParams.set('client', 'gtx')
  url.searchParams.set('sl', 'en')
  url.searchParams.set('tl', 'pt-BR')
  url.searchParams.append('dt', 't')
  url.searchParams.append('dt', 'at')
  url.searchParams.set('q', text)

  let response: Response
  try {
    response = await fetch(url.toString(), {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return { translation: await translateWithMyMemory(text), alternatives: [] }
  }

  if (!response.ok) {
    return { translation: await translateWithMyMemory(text), alternatives: [] }
  }

  const payload: unknown = await response.json()
  const translation = readGoogleTranslation(payload)
  if (!translation) {
    return { translation: await translateWithMyMemory(text), alternatives: [] }
  }
  return { translation, alternatives: readGoogleAlternatives(payload) }
}

async function translateWithConfiguredEndpoint(endpoint: string, text: string): Promise<string> {
  const url = new URL(endpoint)
  url.searchParams.set('q', text)
  url.searchParams.set('langpair', 'en|pt-BR')

  let response: Response
  try {
    response = await fetch(url, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('Sem conexão para traduzir. O trecho fica salvo no livro mesmo assim.')
  }

  if (!response.ok) throw new Error('Não foi possível traduzir agora.')
  const payload = await response.json()
  const translation = readMyMemoryTranslation(payload)
  if (!translation || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translation)) {
    throw new Error('Limite diário de tradução atingido. Tente de novo mais tarde.')
  }
  return translation
}

async function translateWithMyMemory(text: string): Promise<string> {
  const url = new URL(MYMEMORY_ENDPOINT)
  url.searchParams.set('q', text)
  url.searchParams.set('langpair', 'en|pt-BR')

  let response: Response
  try {
    response = await fetch(url, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('Sem conexão para traduzir. O trecho fica salvo no livro mesmo assim.')
  }

  if (!response.ok) throw new Error('Não foi possível traduzir agora.')
  const payload = await response.json()
  const translation = readMyMemoryTranslation(payload)
  if (!translation || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translation)) {
    throw new Error('Limite diário de tradução atingido. Tente de novo mais tarde.')
  }
  return translation
}

async function fetchAlternativeMeanings(phrase: string, contextual: string): Promise<string[]> {
  // MyMemory match list is useful as a dictionary of alternate senses.
  const url = new URL(MYMEMORY_ENDPOINT)
  url.searchParams.set('q', phrase)
  url.searchParams.set('langpair', 'en|pt-BR')

  try {
    const response = await fetch(url, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return []
    const payload = await response.json()
    const primary = readMyMemoryTranslation(payload) ?? ''
    return readMeanings(payload, primary || contextual)
  } catch {
    return []
  }
}

function collectAlternatives(meanings: string[], contextual: string): string[] {
  const unique: string[] = []
  for (const item of meanings) {
    const cleaned = normalizeMeaning(item)
    if (!cleaned) continue
    if (sameMeaning(cleaned, contextual)) continue
    if (looksLikeEnglishEcho(cleaned, contextual)) continue
    if (unique.some((entry) => sameMeaning(entry, cleaned))) continue
    unique.push(cleaned)
    if (unique.length >= MAX_ALTERNATIVE_MEANINGS) break
  }
  return unique
}

/** Drop useless alternatives that just repeat the English source word. */
function looksLikeEnglishEcho(meaning: string, _contextual: string): boolean {
  return /^[A-Za-z][A-Za-z'’\- ]*$/.test(meaning) && !/[àáâãéêíóôõúç]/i.test(meaning)
}

function markPhraseInSentence(phrase: string, sentence: string): { query: string } | null {
  const normalizedSentence = sentence.replace(/\s+/g, ' ').trim()
  if (!normalizedSentence) return null

  const escaped = escapeRegExp(phrase).replace(/\s+/g, '\\s+')
  const pattern = new RegExp(`(^|[^A-Za-z\\u00C0-\\u024F])(${escaped})(?=[^A-Za-z\\u00C0-\\u024F]|$)`, 'i')
  if (!pattern.test(normalizedSentence)) return null

  const query = normalizedSentence.replace(pattern, `$1${MARK_OPEN}$2${MARK_CLOSE}`)
  if (!query.includes(MARK_OPEN)) return null
  if (query.length > MAX_CHARS) return null
  return { query }
}

function extractMarkedTranslation(value: string): string | null {
  MARK_IN_RESULT.lastIndex = 0
  const match = MARK_IN_RESULT.exec(value)
  if (!match) return null
  const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim()
  const cleaned = normalizeMeaning(raw)
  return cleaned || null
}

function normalizeContext(context: string | undefined, phrase: string): string | undefined {
  if (!context) return undefined
  const normalized = context.replace(/\s+/g, ' ').trim()
  if (!normalized) return undefined
  if (sameMeaning(normalized, phrase)) return undefined
  if (normalized.length > MAX_CHARS) return normalized.slice(0, MAX_CHARS)
  return normalized
}

function normalizeNeighbor(after: string | undefined, text: string): string | undefined {
  if (!after) return undefined
  const normalized = after.replace(/\s+/g, ' ').trim()
  if (!normalized || sameMeaning(normalized, text)) return undefined
  if (normalized.length > 240) return normalized.slice(0, 240).trim()
  return normalized
}

function cacheKey(text: string, context?: string, after?: string): string {
  const base = text.toLowerCase()
  const tail = after ? `|aft2:${after.toLowerCase()}` : ''
  if (!context) return `gtx4:${base}${tail}`
  return `${base}|ctx6:${context.toLowerCase()}${tail}`
}

function pushDistinct(options: string[], candidate: string, current: string): void {
  const cleaned = normalizeMeaning(candidate)
  if (!cleaned || sameMeaning(cleaned, current)) return
  if (looksLikeEnglishEcho(cleaned, current)) return
  if (options.some((item) => sameMeaning(item, cleaned))) return
  options.push(cleaned)
}

function stripSuffixTranslation(full: string, suffix: string): string | null {
  const source = full.replace(/\s+/g, ' ').trim()
  const tail = suffix.replace(/\s+/g, ' ').trim()
  if (!source || !tail) return null
  if (!source.toLowerCase().endsWith(tail.toLowerCase())) return null
  const cut = source
    .slice(0, source.length - tail.length)
    .replace(/[\s.!?…,;:]+$/g, '')
    .trim()
  return cut.length >= 2 ? cut : null
}

const LEADING_GLUE = /^(e|ou|de|da|do|das|dos|a|o|as|os|um|uma|que|se|em|no|na|nos|nas)$/i

/** Words that appear once the phrase is removed from the sentence — the sense in this passage. */
function glossFromDifference(full: string, reduced: string): string | null {
  const fullWords = full
    .replace(/[“”".,;:!?…]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const reducedStems = contentStems(reduced)
  const kind = fullWords.map((word) => {
    const value = stem(word)
    if (value.length < 4) return 'short' as const
    return reducedStems.has(value) ? ('shared' as const) : ('new' as const)
  })

  let best: string[] | null = null
  let current: string[] = []
  let hasNew = false
  const flush = () => {
    if (hasNew && current.length > 0 && current.length <= 6 && (!best || current.length < best.length)) {
      best = [...current]
    }
    current = []
    hasNew = false
  }

  for (let index = 0; index < fullWords.length; index += 1) {
    if (kind[index] === 'shared') {
      flush()
      continue
    }
    current.push(fullWords[index] ?? '')
    if (kind[index] === 'new') hasNew = true
  }
  flush()
  if (!best) return null

  const gloss = trimGlue(best)
  if (gloss.length === 0 || gloss.length > 6) return null
  return gloss.join(' ')
}

function trimGlue(words: string[]): string[] {
  const copy = [...words]
  while (copy.length > 0 && LEADING_GLUE.test(copy[0] ?? '')) copy.shift()
  while (copy.length > 0 && LEADING_GLUE.test(copy[copy.length - 1] ?? '')) copy.pop()
  return copy
}

function sentenceLeavingPhrase(sentence: string, phrase: string): string | null {
  const escaped = escapeRegExp(phrase).replace(/\s+/g, '\\s+')
  const pattern = new RegExp(`(^|[^A-Za-z\\u00C0-\\u024F])(${escaped})(?=[^A-Za-z\\u00C0-\\u024F]|$)`, 'i')
  if (!pattern.test(sentence)) return null
  const removed = sentence
    .replace(pattern, '$1 ')
    .replace(/\s+([,.;!?…])/g, '$1')
    .replace(/\b(and|or|but)\s*([.!?…])/gi, '$2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!removed || sameMeaning(removed, sentence)) return null
  if (removed.split(/\s+/).length < 2) return null
  return removed
}

function contentStems(text: string): Set<string> {
  const stems = new Set<string>()
  for (const word of text.split(/\s+/)) {
    const value = stem(word)
    if (value.length >= 4) stems.add(value)
  }
  return stems
}

function overlapScore(candidate: string, stems: Set<string>): number {
  let score = 0
  for (const value of contentStems(candidate)) {
    if (stems.has(value)) score += 1
  }
  return score
}

function stem(word: string): string {
  const letters = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
  if (letters.length <= 4) return letters
  return letters.slice(0, 5)
}

function sameMeaning(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function readGoogleTranslation(payload: unknown): string | null {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null
  const chunks = payload[0]
    .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return chunks || null
}

function readGoogleAlternatives(payload: unknown): string[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[5])) return []
  const found: string[] = []
  for (const group of payload[5]) {
    if (!Array.isArray(group) || !Array.isArray(group[2])) continue
    for (const alt of group[2]) {
      if (!Array.isArray(alt) || typeof alt[0] !== 'string') continue
      const text = alt[0].replace(/\s+/g, ' ').trim()
      if (!text || found.some((item) => sameMeaning(item, text))) continue
      found.push(text)
    }
  }
  return found
}

function readMyMemoryTranslation(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const data = payload as { responseData?: { translatedText?: unknown } }
  const text = data.responseData?.translatedText
  return typeof text === 'string' ? text.trim() : null
}

function readMeanings(payload: unknown, primary: string): string[] {
  if (!payload || typeof payload !== 'object') return []
  const matches = (payload as { matches?: unknown }).matches
  if (!Array.isArray(matches)) return primary ? [primary] : []

  const ranked = matches
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const item = entry as { translation?: unknown; quality?: unknown; match?: unknown; 'usage-count'?: unknown }
      if (typeof item.translation !== 'string') return null
      const translation = normalizeMeaning(item.translation)
      if (!translation) return null
      return {
        translation,
        quality: Number(item.quality) || 0,
        match: Number(item.match) || 0,
        usage: Number(item['usage-count']) || 0,
      }
    })
    .filter((entry): entry is { translation: string; quality: number; match: number; usage: number } => entry !== null)
    .sort((a, b) => b.match - a.match || b.quality - a.quality || b.usage - a.usage)

  const unique: string[] = []
  for (const entry of ranked) {
    if (unique.some((item) => item.toLowerCase() === entry.translation.toLowerCase())) continue
    unique.push(entry.translation)
    if (unique.length >= MAX_MEANINGS) break
  }

  const primaryNormalized = normalizeMeaning(primary)
  if (primaryNormalized && !unique.some((item) => item.toLowerCase() === primaryNormalized.toLowerCase())) {
    unique.unshift(primaryNormalized)
  }

  return unique.slice(0, MAX_MEANINGS)
}

function normalizeMeaning(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s.:;\-–—]+/, '')
    .replace(/[.]+$/g, '')
    .trim()
}
