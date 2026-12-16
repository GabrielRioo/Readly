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
  /** Previous sentence. Repeated nouns borrow the adjective from here (glass balls → ball). */
  before?: string
  /** Following sentence. Narrative context avoids literal calques such as sign in → login. */
  after?: string
  /** Skip the local cache and do not write the result back. Used by a manual recheck. */
  fresh?: boolean
  /** When the reader picks a sentence translation, store it with the gloss. */
  sentenceTranslation?: string
}

export interface RecheckOption {
  kind: 'gloss' | 'sentence'
  text: string
}

export interface RecheckResult {
  /** Other readings for this text in context, excluding the one the reader already has. */
  options: RecheckOption[]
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
  const before = normalizeNeighbor(options?.before, text)
  const after = normalizeNeighbor(options?.after, text)
  const key = cacheKey(text, context, before, after)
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
      ? await requestContextualTranslation(text, context, before, after)
      : await requestPlainTranslation(text, before, after)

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

/**
 * Other readings after the reader says the current one is wrong.
 * Does not treat “the engine repeated itself” as proof that the current text is right.
 */
export async function recheckTranslation(input: {
  text: string
  current: string
  /** Sentence translation currently on screen, when the lookup is a short word. */
  sentence?: string
  context?: string
  before?: string
  after?: string
}): Promise<RecheckResult> {
  const current = input.current.replace(/\s+/g, ' ').trim()
  const shownSentence = input.sentence?.replace(/\s+/g, ' ').trim()
  const result = await translateToPortuguese(input.text, {
    context: input.context,
    before: input.before,
    after: input.after,
    fresh: true,
  })

  const options: RecheckOption[] = []
  if (
    shownSentence &&
    result.sentenceTranslation &&
    !sameMeaning(result.sentenceTranslation, shownSentence)
  ) {
    pushOption(options, 'sentence', result.sentenceTranslation, shownSentence)
  }

  pushOption(options, 'gloss', result.translation, current)
  for (const meaning of result.meanings) pushOption(options, 'gloss', meaning, current)

  const sentenceSource = input.context && shouldUseSentenceContext(input.text) ? input.context : input.text
  const clarified = usableClarification(sentenceSource, input.before, input.after)
  const [sentenceGoogle, wordGoogle] = await Promise.all([
    fetchGoogle(clarified),
    fetchGoogle(input.text.replace(/\s+/g, ' ').trim()),
  ])

  const wordInSentence = Boolean(input.context && shouldUseSentenceContext(input.text))
  if (wordInSentence && shownSentence) {
    for (const alt of sentenceGoogle.alternatives) pushOption(options, 'sentence', alt, shownSentence)
  } else if (!wordInSentence) {
    for (const alt of sentenceGoogle.alternatives) pushOption(options, 'gloss', alt, current)
  }

  for (const sense of wordGoogle.senses) pushOption(options, 'gloss', sense, current)
  for (const alt of wordGoogle.alternatives) pushOption(options, 'gloss', alt, current)

  return { options: options.slice(0, 4) }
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
  const before = normalizeNeighbor(options?.before, text)
  const after = normalizeNeighbor(options?.after, text)
  const key = cacheKey(text, context, before, after)
  const existing = await db.translations.get(key)
  const sentence =
    options?.sentenceTranslation?.replace(/\s+/g, ' ').trim() || existing?.sentenceTranslation
  await db.translations.put({
    key,
    translation: chosen,
    meanings: (existing?.meanings ?? []).filter((meaning) => !sameMeaning(meaning, chosen)),
    sentenceTranslation: sentence,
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
  before?: string,
  after?: string,
): Promise<TranslationResult> {
  const full = usableClarification(sentence, before, after)
  const reducedRaw = sentenceLeavingPhrase(sentence, phrase)
  const reduced = reducedRaw ? usableClarification(reducedRaw, before, after) : null
  const [sentenceResult, reducedResult, phraseResult, marked] = await Promise.all([
    after ? translateWithFollower(full, after) : translatePassage(full),
    reduced
      ? after
        ? translateWithFollower(reduced, after)
        : translatePassage(reduced)
      : Promise.resolve(null),
    fetchGoogle(phrase),
    markedPhraseInContext(phrase, full, after),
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
    phraseResult.senses,
  )
  const pool = [...phraseResult.alternatives]
  if (gloss && fitsSelection(gloss, phrase)) pool.push(gloss)
  const contextualMeanings = collectAlternatives(pool, primary).filter((item) => fitsSelection(item, phrase))
  const sentenceStems = contentStems(sentenceResult.translation)
  const meanings =
    sentenceStems.size === 0
      ? contextualMeanings
      : contextualMeanings.filter(
          (item) => overlapScore(item, sentenceStems) > 0 || overlapScore(item, contentStems(primary)) > 0,
        )

  return {
    translation: primary,
    meanings,
    sentenceTranslation: sentenceResult.translation || undefined,
  }
}

async function requestPlainTranslation(
  text: string,
  before?: string,
  after?: string,
): Promise<TranslationResult> {
  const source = usableClarification(text, before, after)
  if (after) {
    const window = await translateWithFollower(source, after)
    return {
      translation: window.translation,
      meanings: collectAlternatives(window.alternatives, window.translation),
    }
  }

  const result = await fetchGoogle(source)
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

/** The popup shows only the selection. A one-word lookup must not come back as a sentence fragment. */
function fitsSelection(candidate: string, source: string): boolean {
  const sourceWords = source.split(/\s+/).filter(Boolean).length
  const words = candidate.split(/\s+/).filter(Boolean)
  if (sourceWords === 0 || words.length === 0) return false
  const content = contentStems(candidate).size
  if (sourceWords === 1) {
    if (words.length > 2) return false
    if (words.length === 1) return true
    return content === 1
  }
  if (words.length > Math.max(4, sourceWords * 2 + 1)) return false
  const allowance = sourceWords
  return content > 0 && content <= allowance
}

function choosePhraseTranslation(
  phrase: string,
  sentence: string,
  marked: string | null,
  plain: string,
  gloss: string | null,
  senses: string[],
): string {
  const sentenceStems = contentStems(sentence)
  const markedOk = marked && fitsSelection(marked, phrase) ? marked : null
  const plainOk = fitsSelection(plain, phrase) ? plain : null
  const glossOk = gloss && fitsSelection(gloss, phrase) ? gloss : null
  const senseOk =
    senses.find((sense) => fitsSelection(sense, phrase) && overlapScore(sense, sentenceStems) > 0) ?? null
  const hits = (value: string | null) => Boolean(value && overlapScore(value, sentenceStems) > 0)
  const sourceWords = phrase.split(/\s+/).filter(Boolean).length

  if (sourceWords === 1) {
    const ranked = [glossOk, senseOk, markedOk, plainOk]
      .filter((item): item is string => Boolean(item && hits(item)))
      .sort((a, b) => a.split(/\s+/).length - b.split(/\s+/).length || a.length - b.length)
    if (ranked[0]) return ranked[0]
  }

  if (glossOk && hits(glossOk)) return glossOk
  if (senseOk && hits(senseOk)) return senseOk
  if (markedOk && hits(markedOk)) return markedOk

  const contextual = [plainOk]
    .filter((item): item is string => Boolean(item && hits(item)))
    .sort((a, b) => a.split(/\s+/).length - b.split(/\s+/).length)
  if (contextual[0]) return contextual[0]
  if (sourceWords === 1) {
    const short = [glossOk, senseOk, plainOk, markedOk].find((item): item is string => Boolean(item))
    if (short) return short
  }
  if (markedOk) return markedOk
  if (plainOk) return plainOk
  const firstPlain = plain.split(/\s+/).filter(Boolean)[0]
  return sourceWords === 1 && firstPlain ? firstPlain : marked || plain
}

const googleMemo = new Map<string, Promise<GoogleReading>>()

interface GoogleReading {
  translation: string
  alternatives: string[]
  senses: string[]
}

function fetchGoogle(text: string): Promise<GoogleReading> {
  const hit = googleMemo.get(text)
  if (hit) return hit
  const pending = requestGoogle(text)
  googleMemo.set(text, pending)
  pending.catch(() => {
    if (googleMemo.get(text) === pending) googleMemo.delete(text)
  })
  return pending
}

async function requestGoogle(text: string): Promise<GoogleReading> {
  const configured = import.meta.env.VITE_TRANSLATION_API_URL?.trim()
  if (configured) {
    return { translation: await translateWithConfiguredEndpoint(configured, text), alternatives: [], senses: [] }
  }

  const url = new URL(GOOGLE_ENDPOINT)
  url.searchParams.set('client', 'gtx')
  url.searchParams.set('sl', 'en')
  url.searchParams.set('tl', 'pt-BR')
  url.searchParams.append('dt', 't')
  url.searchParams.append('dt', 'at')
  url.searchParams.append('dt', 'bd')
  url.searchParams.set('q', text)

  let response: Response
  try {
    response = await fetch(url.toString(), {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return { translation: await translateWithMyMemory(text), alternatives: [], senses: [] }
  }

  if (!response.ok) {
    return { translation: await translateWithMyMemory(text), alternatives: [], senses: [] }
  }

  const payload: unknown = await response.json()
  const translation = readGoogleTranslation(payload)
  if (!translation) {
    return { translation: await translateWithMyMemory(text), alternatives: [], senses: [] }
  }
  return {
    translation,
    alternatives: readGoogleAlternatives(payload),
    senses: readGoogleSenses(payload),
  }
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

function cacheKey(text: string, context?: string, before?: string, after?: string): string {
  const base = text.toLowerCase()
  const lead = before ? `|bef:${before.toLowerCase()}` : ''
  const tail = after ? `|aft3:${after.toLowerCase()}` : ''
  if (!context) return `gtx6:${base}${lead}${tail}`
  return `${base}|ctx8:${context.toLowerCase()}${lead}${tail}`
}

function pushOption(
  options: RecheckOption[],
  kind: RecheckOption['kind'],
  candidate: string,
  current: string,
): void {
  const cleaned = normalizeMeaning(candidate)
  if (!cleaned || sameMeaning(cleaned, current)) return
  if (looksLikeEnglishEcho(cleaned, current)) return
  if (kind === 'gloss' && cleaned.split(/\s+/).length > 8) return
  if (cleaned.length > 400) return
  if (options.some((item) => item.kind === kind && sameMeaning(item.text, cleaned))) return
  options.push({ kind, text: cleaned })
}

const FUNCTION_WORD =
  /^(the|a|an|of|in|on|at|to|for|and|or|but|with|from|by|as|into|over|after|before|about|one|two|three|four|five|six|her|his|its|their|our|my|your|this|that|these|those|some|any|each|both|few|many|other|another|same|such|no|not|very|too|also|just|than|then|there|here|when|where|which|who|whom|whose|what|how|all|per)$/i

/**
 * Google translates a bare repeated noun on its own ("ball" → "baile") even when the
 * previous sentence already said "glass balls". Copy that adjective into the query only.
 */
function usableClarification(sentence: string, before?: string, after?: string): string {
  const clarified = clarifyWithNearbyModifiers(sentence, before, after)
  return clarified.length <= MAX_CHARS ? clarified : sentence
}

function clarifyWithNearbyModifiers(sentence: string, before?: string, after?: string): string {
  if (!before && !after) return sentence

  let result = sentence
  const seen = new Set<string>()
  const tokens = sentence.match(/[A-Za-z][A-Za-z'’-]+/g) ?? []
  for (const token of tokens) {
    const lemma = singularize(token)
    if (lemma.length < 4 || FUNCTION_WORD.test(token) || seen.has(lemma)) continue
    seen.add(lemma)
    const modifier =
      (before && nearbyModifier(before, lemma)) || (after && nearbyModifier(after, lemma)) || null
    if (!modifier) continue
    const nounPattern = new RegExp(`\\b(${escapeRegExp(lemma)}(?:es|s)?)\\b`, 'ig')
    result = result.replace(nounPattern, (full: string, _noun: string, offset: number, source: string) => {
      const lead = source.slice(Math.max(0, offset - modifier.length - 1), offset)
      if (new RegExp(`${escapeRegExp(modifier)}\\s+$`, 'i').test(lead)) return full
      return `${modifier} ${full}`
    })
  }
  return result
}

function nearbyModifier(neighbors: string, lemma: string): string | null {
  const pattern = new RegExp(`\\b([A-Za-z][A-Za-z'’-]{2,})\\s+${escapeRegExp(lemma)}(?:es|s)?\\b`, 'gi')
  let found: string | null = null
  for (const match of neighbors.matchAll(pattern)) {
    const adjective = match[1] ?? ''
    if (FUNCTION_WORD.test(adjective) || /['’]s?$/i.test(adjective)) continue
    if (singularize(adjective) === lemma) continue
    found = adjective.toLowerCase()
  }
  return found
}

function singularize(word: string): string {
  const lower = word.toLowerCase()
  if (lower.endsWith('ies') && lower.length > 4) return `${lower.slice(0, -3)}y`
  if (/(ches|shes|sses|xes|zes)$/.test(lower) && lower.length > 4) return lower.slice(0, -2)
  if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length > 3) return lower.slice(0, -1)
  return lower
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

  const gloss = trimGlue(best).filter((word) => {
    const value = stem(word)
    return value.length >= 4 && !reducedStems.has(value)
  })
  if (gloss.length === 0 || gloss.length > 2) return null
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
  let letters = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
  if (letters.length > 4 && letters.endsWith('s')) letters = letters.slice(0, -1)
  if (letters.length <= 4) return letters
  return letters.slice(0, 4)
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

function readGoogleSenses(payload: unknown): string[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return []
  const found: string[] = []
  for (const entry of payload[1]) {
    if (!Array.isArray(entry) || !Array.isArray(entry[1])) continue
    for (const sense of entry[1]) {
      if (typeof sense !== 'string') continue
      const text = normalizeMeaning(sense)
      if (!text || text.length > 40 || text.split(/\s+/).length > 4) continue
      if (found.some((item) => sameMeaning(item, text))) continue
      found.push(text)
      if (found.length >= 6) return found
    }
  }
  return found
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
