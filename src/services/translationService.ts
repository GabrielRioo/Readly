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
const ANY_MARK = /⟦|⟧|\[|\]|«|»/g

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
  const key = cacheKey(text, context)
  const cached = await db.translations.get(key)
  if (cached) {
    return {
      translation: cached.translation,
      meanings: cached.meanings ?? [],
      sentenceTranslation: cached.sentenceTranslation,
    }
  }

  const result =
    context && shouldUseSentenceContext(text)
      ? await requestContextualTranslation(text, context)
      : await requestPlainTranslation(text)

  await db.translations.put({
    key,
    translation: result.translation,
    meanings: result.meanings,
    sentenceTranslation: result.sentenceTranslation,
    createdAt: Date.now(),
  })
  return result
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
): Promise<TranslationResult> {
  const marked = markPhraseInSentence(phrase, sentence)
  if (!marked) return requestPlainTranslation(phrase)

  // Google handles literary context much better than MyMemory (e.g. bold → ousado).
  const contextualRaw = await translateWithGoogle(marked.query)
  const extracted = extractMarkedTranslation(contextualRaw)
  const sentenceTranslation = stripMarkers(contextualRaw)

  const alternatives = await fetchAlternativeMeanings(phrase, extracted || '')
  const primary = extracted || (await translateWithGoogle(phrase))

  return {
    translation: primary,
    meanings: collectAlternatives(alternatives, primary),
    sentenceTranslation: sentenceTranslation || undefined,
  }
}

async function requestPlainTranslation(text: string): Promise<TranslationResult> {
  const translation = await translateWithGoogle(text)
  if (!shouldUseSentenceContext(text)) {
    return { translation, meanings: [] }
  }

  const alternatives = await fetchAlternativeMeanings(text, translation)
  return {
    translation,
    meanings: collectAlternatives(alternatives, translation),
  }
}

async function translateWithGoogle(text: string): Promise<string> {
  const configured = import.meta.env.VITE_TRANSLATION_API_URL?.trim()
  if (configured) {
    return translateWithConfiguredEndpoint(configured, text)
  }

  const url = new URL(GOOGLE_ENDPOINT)
  url.searchParams.set('client', 'gtx')
  url.searchParams.set('sl', 'en')
  url.searchParams.set('tl', 'pt-BR')
  url.searchParams.set('dt', 't')
  url.searchParams.set('q', text)

  let response: Response
  try {
    response = await fetch(url.toString(), {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // Fall back to MyMemory if Google is blocked.
    return translateWithMyMemory(text)
  }

  if (!response.ok) {
    return translateWithMyMemory(text)
  }

  const payload: unknown = await response.json()
  const translation = readGoogleTranslation(payload)
  if (!translation) {
    return translateWithMyMemory(text)
  }
  return translation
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

function stripMarkers(value: string): string {
  MARK_IN_RESULT.lastIndex = 0
  return value
    .replace(MARK_IN_RESULT, (_, a: string | undefined, b: string | undefined, c: string | undefined) =>
      (a ?? b ?? c ?? '').trim(),
    )
    .replace(ANY_MARK, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeContext(context: string | undefined, phrase: string): string | undefined {
  if (!context) return undefined
  const normalized = context.replace(/\s+/g, ' ').trim()
  if (!normalized) return undefined
  if (sameMeaning(normalized, phrase)) return undefined
  if (normalized.length > MAX_CHARS) return normalized.slice(0, MAX_CHARS)
  return normalized
}

function cacheKey(text: string, context?: string): string {
  const base = text.toLowerCase()
  if (!context) return `gtx2:${base}`
  // Versioned: strip HTML from MyMemory alternate meanings.
  return `${base}|ctx4:${context.toLowerCase()}`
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
