export interface SpeechOptions {
  rate: number
  voiceURI: string
}

export interface SpeechState {
  status: 'idle' | 'playing' | 'paused'
  index: number
  total: number
  /** Absolute char offsets into the spoken plain text for the active chunk. */
  chunkStart: number
  chunkEnd: number
  /** Word-level highlight within the spoken text (karaoke). */
  highlightStart: number
  highlightEnd: number
  spokenText: string
}

export type SpeakResult = 'started' | 'empty' | 'online-failed'

/** American Google TTS — the voice most people already like for reading. */
export const ONLINE_ENGLISH_VOICE_URI = 'online:en'

export const ONLINE_ENGLISH_VOICE_LABEL = 'Voz americana online (leitura)'

/** British Google TTS — UK accent, useful as a second reading option. */
export const ONLINE_READING_VOICE_URI = 'online:en-gb'

export const ONLINE_READING_VOICE_LABEL = 'Voz britânica online (leitura)'

export const ONLINE_TTS_FAILED_MESSAGE =
  'Não deu para tocar a voz online em inglês. Confira a internet e tente de novo. Sem voz inglesa instalada no Windows, o navegador só tem português.'

function isOnlineVoiceURI(voiceURI: string): boolean {
  return voiceURI === ONLINE_ENGLISH_VOICE_URI || voiceURI === ONLINE_READING_VOICE_URI
}

function onlineVoiceLang(voiceURI: string): string {
  return voiceURI === ONLINE_READING_VOICE_URI ? 'en-GB' : 'en-US'
}

const LOCAL_CHUNK_LIMIT = 220
/** Shorter online clips = more hard resync points (each clip start/end is exact). */
const ONLINE_CHUNK_LIMIT = 120
const VOICE_WAIT_MS = 2500
/**
 * Google Translate TTS pads clips with silence. Mapping currentTime/duration
 * without correcting that makes the highlight lag behind the voice.
 */
const ONLINE_SPEECH_START_SEC = 0.06
const ONLINE_SPEECH_END_FACTOR = 0.8

export function splitForSpeech(text: string, limit = LOCAL_CHUNK_LIMIT): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return []

  const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [cleaned]
  const chunks: string[] = []
  let current = ''

  for (const sentence of sentences) {
    const part = sentence.trim()
    if (!part) continue
    if (part.length > limit) {
      if (current) {
        chunks.push(current)
        current = ''
      }
      chunks.push(...splitLongPart(part, limit))
      continue
    }
    const next = current ? `${current} ${part}` : part
    if (next.length > limit && current) {
      chunks.push(current)
      current = part
    } else {
      current = next
    }
  }

  if (current) chunks.push(current)
  return chunks
}

function splitLongPart(text: string, limit: number): string[] {
  const words = text.split(' ')
  const parts: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > limit && current) {
      parts.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) parts.push(current)
  return parts
}

export function listEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return []
  return window.speechSynthesis
    .getVoices()
    .filter(isEnglishVoice)
    .sort((a, b) => a.name.localeCompare(b.name))
}

function isEnglishVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = voice.lang.toLowerCase().replace('_', '-')
  if (lang.startsWith('en')) return true
  return (
    /\ben(-|_)?(us|gb|au|in|ie|za)?\b|english|americano|brit[aá]nic/i.test(voice.name) &&
    !/portugu|brazil|brasil|pt[-_]?br/i.test(voice.name)
  )
}

export function resolveEnglishVoice(voiceURI: string): SpeechSynthesisVoice | undefined {
  if (isOnlineVoiceURI(voiceURI)) return undefined
  const voices = listEnglishVoices()
  if (voices.length === 0) return undefined

  const selected = voiceURI ? voices.find((voice) => voice.voiceURI === voiceURI) : undefined
  if (selected) return selected
  if (voiceURI) return undefined

  return voices
    .slice()
    .sort((a, b) => englishVoiceScore(b) - englishVoiceScore(a))[0]
}

function englishVoiceScore(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase().replace('_', '-')
  let score = 0
  if (lang.startsWith('en-us')) score += 40
  else if (lang.startsWith('en-gb')) score += 30
  else if (lang.startsWith('en')) score += 20
  if (/google/i.test(voice.name) && !voice.localService) score += 25
  if (voice.localService) score += 10
  if (/natural|neural|online/i.test(voice.name)) score += 10
  // Prefer narrator-style voices for book listening when auto-picking.
  if (/aria|jenny|guy|andrew|emma|sonia|ryan|natasha|samantha|davis|neural/i.test(voice.name)) {
    score += 18
  }
  if (/microsoft|apple|zira|david/i.test(voice.name)) score += 5
  if (/portugu|brazil|brasil/i.test(voice.name)) score -= 100
  return score
}

export function whenEnglishVoicesReady(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !window.speechSynthesis) return Promise.resolve([])

  const existing = listEnglishVoices()
  if (existing.length > 0) return Promise.resolve(existing)

  return new Promise((resolve) => {
    const finish = () => {
      window.speechSynthesis.removeEventListener('voiceschanged', onChange)
      window.clearTimeout(timeout)
      resolve(listEnglishVoices())
    }
    const onChange = () => {
      if (listEnglishVoices().length > 0) finish()
    }
    const timeout = window.setTimeout(finish, VOICE_WAIT_MS)
    window.speechSynthesis.addEventListener('voiceschanged', onChange)
    window.speechSynthesis.getVoices()
  })
}

function shouldUseOnlineVoice(voiceURI: string, hasLocalEnglish: boolean): boolean {
  if (isOnlineVoiceURI(voiceURI)) return true
  if (!hasLocalEnglish) return true
  return false
}

function onlineTtsUrl(text: string, voiceURI: string): string {
  const params = new URLSearchParams({
    ie: 'UTF-8',
    client: 'tw-ob',
    tl: onlineVoiceLang(voiceURI),
    q: text,
  })
  return `https://translate.google.com/translate_tts?${params.toString()}`
}

export class SpeechPlayer {
  private chunks: string[] = []
  private chunkStarts: number[] = []
  private spokenText = ''
  private index = 0
  private stopped = true
  private utteranceId = 0
  private mode: 'local' | 'online' = 'local'
  private audio: HTMLAudioElement | null = null
  private progressTimer: number | null = null
  private chunkWait: { resolve: () => void; reject: (error: Error) => void } | null = null
  private options: SpeechOptions = { rate: 1, voiceURI: '' }
  private state: SpeechState = idleSpeechState()
  private readonly onChange: (state: SpeechState) => void

  constructor(onChange: (state: SpeechState) => void) {
    this.onChange = onChange
  }

  get status(): SpeechState['status'] {
    return this.state.status
  }

  setOptions(options: SpeechOptions): void {
    this.options = options
  }

  async speak(text: string): Promise<SpeakResult> {
    this.invalidate()
    const voices = await whenEnglishVoicesReady()
    const useOnline = shouldUseOnlineVoice(this.options.voiceURI, voices.length > 0)
    this.mode = useOnline ? 'online' : 'local'
    this.prepareChunks(text, useOnline ? ONLINE_CHUNK_LIMIT : LOCAL_CHUNK_LIMIT)
    this.index = 0
    this.stopped = this.chunks.length === 0
    if (this.stopped) {
      this.emit(idleSpeechState())
      return 'empty'
    }

    const run = this.utteranceId
    await wait(40)
    if (this.stopped || this.utteranceId !== run) return 'empty'

    if (this.mode === 'online') {
      try {
        await this.speakOnlineCurrent(run)
        return 'started'
      } catch {
        this.stopped = true
        this.resetChunks()
        this.emit(idleSpeechState())
        return 'online-failed'
      }
    }

    if (!resolveEnglishVoice(this.options.voiceURI)) {
      // Local selection vanished; fall back to online English.
      this.mode = 'online'
      this.prepareChunks(text, ONLINE_CHUNK_LIMIT)
      try {
        await this.speakOnlineCurrent(run)
        return 'started'
      } catch {
        this.stopped = true
        this.resetChunks()
        this.emit(idleSpeechState())
        return 'online-failed'
      }
    }

    this.speakLocalCurrent()
    return 'started'
  }

  pause(): void {
    if (this.state.status !== 'playing') return
    this.clearProgressTimer()
    if (this.mode === 'online') {
      this.audio?.pause()
      this.emit(this.snapshot('paused'))
      return
    }
    this.stopped = true
    this.invalidate()
    this.emit(this.snapshot('paused'))
  }

  resume(): void {
    if (this.state.status !== 'paused') return
    if (this.mode === 'online') {
      if (this.audio && !this.audio.ended) {
        void this.audio.play().then(() => {
          this.startOnlineProgress(this.utteranceId, this.chunks[this.index] ?? '')
          this.emit(this.snapshot('playing'))
        })
        return
      }
      this.stopped = false
      const run = this.utteranceId
      void this.speakOnlineCurrent(run).catch(() => {
        this.stopped = true
        this.emit(this.snapshot('idle'))
      })
      return
    }
    this.stopped = false
    void wait(50).then(() => this.speakLocalCurrent())
  }

  stop(): void {
    this.stopped = true
    this.resetChunks()
    this.index = 0
    this.invalidate()
    this.emit(idleSpeechState())
  }

  private prepareChunks(text: string, limit: number): void {
    this.spokenText = text.replace(/\s+/g, ' ').trim()
    this.chunks = splitForSpeech(this.spokenText, limit)
    this.chunkStarts = locateChunkStarts(this.spokenText, this.chunks)
  }

  private resetChunks(): void {
    this.chunks = []
    this.chunkStarts = []
    this.spokenText = ''
  }

  private invalidate(): void {
    this.utteranceId += 1
    this.clearProgressTimer()
    if (this.chunkWait) {
      const wait = this.chunkWait
      this.chunkWait = null
      wait.resolve()
    }
    if (this.audio) {
      this.audio.onended = null
      this.audio.onerror = null
      this.audio.pause()
      this.audio.removeAttribute('src')
      this.audio.load()
      this.audio = null
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
  }

  private speakLocalCurrent(): void {
    if (this.stopped || this.index >= this.chunks.length) {
      this.stopped = true
      this.emit(idleSpeechState())
      return
    }

    const voice = resolveEnglishVoice(this.options.voiceURI)
    if (!voice) {
      this.stopped = true
      this.emit(this.snapshot('idle'))
      return
    }

    const id = ++this.utteranceId
    const chunk = this.chunks[this.index] ?? ''
    const utterance = new SpeechSynthesisUtterance(chunk)
    utterance.rate = this.options.rate
    utterance.voice = voice
    utterance.lang = voice.lang || 'en-US'
    let sawBoundary = false

    utterance.onboundary = (event) => {
      if (this.stopped || id !== this.utteranceId) return
      if (event.name !== 'word' && event.name !== 'Word') return
      sawBoundary = true
      // Progressive fill through the spoken word — follows the engine when boundaries exist.
      const charLength =
        'charLength' in event && typeof event.charLength === 'number' && event.charLength > 0
          ? event.charLength
          : wordSpanAt(chunk, event.charIndex).length
      this.emitProgressiveThrough(chunk, event.charIndex + charLength)
    }

    utterance.onend = () => {
      this.clearProgressTimer()
      if (this.stopped || id !== this.utteranceId) return
      this.emitProgressiveRatio(chunk, 1)
      this.index += 1
      this.speakLocalCurrent()
    }
    utterance.onerror = () => {
      this.clearProgressTimer()
      if (this.stopped || id !== this.utteranceId) return
      this.stopped = true
      this.emit(this.snapshot('idle'))
    }

    this.emit(this.snapshot('playing', this. progressiveHighlight(this.index, 0)))
    this.startEstimatedProgress(id, chunk, () => sawBoundary)
    window.speechSynthesis.speak(utterance)
  }

  private async speakOnlineCurrent(run: number): Promise<void> {
    if (this.stopped || this.utteranceId !== run) return
    if (this.index >= this.chunks.length) {
      this.stopped = true
      this.emit(idleSpeechState())
      return
    }

    const text = this.chunks[this.index] ?? ''
    const audio = new Audio()
    audio.setAttribute('referrerpolicy', 'no-referrer')
    audio.preload = 'auto'
    audio.src = onlineTtsUrl(text, this.options.voiceURI)
    audio.playbackRate = clampRate(this.options.rate)
    this.audio = audio

    this.emit(this.snapshot('playing', this.progressiveHighlight(this.index, 0)))
    this.startOnlineProgress(run, text)

    await new Promise<void>((resolve, reject) => {
      this.chunkWait = { resolve, reject }
      audio.onended = () => {
        this.chunkWait = null
        resolve()
      }
      audio.onerror = () => {
        this.chunkWait = null
        reject(new Error('online-tts-failed'))
      }
      void audio.play().catch((error) => {
        this.chunkWait = null
        reject(error instanceof Error ? error : new Error('online-tts-failed'))
      })
    })

    this.clearProgressTimer()
    if (this.stopped || this.utteranceId !== run) return
    this.emitProgressiveRatio(text, 1)
    this.index += 1
    await this.speakOnlineCurrent(run)
  }

  private startOnlineProgress(run: number, chunk: string): void {
    this.clearProgressTimer()
    const estimatedSec = estimateSpeechSeconds(chunk, this.options.rate)

    const tick = () => {
      if (this.stopped || this.utteranceId !== run) return
      const audio = this.audio
      if (!audio || audio.paused) return
      if (audio.currentTime < ONLINE_SPEECH_START_SEC) {
        this.emit(this.snapshot('playing', this.progressiveHighlight(this.index, 0)))
        return
      }
      const realDuration =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
      const mediaDuration = realDuration > 0 ? realDuration : estimatedSec
      // Trim leading/trailing pad so progress tracks audible speech, not silence.
      const speechStart = ONLINE_SPEECH_START_SEC
      const speechEnd = Math.max(
        speechStart + 0.25,
        Math.min(mediaDuration * ONLINE_SPEECH_END_FACTOR, estimatedSec + speechStart),
      )
      const ratio = Math.min(
        1,
        Math.max(0, (audio.currentTime - speechStart) / Math.max(0.05, speechEnd - speechStart)),
      )
      this.emitProgressiveRatio(chunk, ratio)
    }

    tick()
    this.progressTimer = window.setInterval(tick, 32)
  }

  /** Time-based progressive fill when the voice engine skips word boundaries. */
  private startEstimatedProgress(
    run: number,
    chunk: string,
    shouldPause: () => boolean,
  ): void {
    this.clearProgressTimer()
    const startedAt = performance.now()
    const estimatedSec = estimateSpeechSeconds(chunk, this.options.rate)

    this.progressTimer = window.setInterval(() => {
      if (this.stopped || this.utteranceId !== run) return
      if (shouldPause()) {
        this.clearProgressTimer()
        return
      }
      const elapsed = (performance.now() - startedAt) / 1000
      const ratio = Math.min(1, Math.max(0, elapsed / Math.max(0.05, estimatedSec)))
      this.emitProgressiveRatio(chunk, ratio)
    }, 33)
  }

  private emitProgressiveThrough(chunk: string, localEnd: number): void {
    const through = clampIndex(localEnd, 0, chunk.length)
    const snapped = snapToWordEnd(chunk, through)
    const absoluteStart = this.chunkStarts[this.index] ?? 0
    this.emit(
      this.snapshot('playing', {
        highlightStart: absoluteStart,
        highlightEnd: absoluteStart + snapped,
      }),
    )
  }

  private emitProgressiveRatio(chunk: string, ratio: number): void {
    const through = spokenThroughAtRatio(chunk, ratio)
    const absoluteStart = this.chunkStarts[this.index] ?? 0
    this.emit(
      this.snapshot('playing', {
        highlightStart: absoluteStart,
        highlightEnd: absoluteStart + through,
      }),
    )
  }

  private clearProgressTimer(): void {
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer)
      this.progressTimer = null
    }
  }

  /** Progressive "read so far" span inside the active chunk. */
  private progressiveHighlight(
    index: number,
    ratio: number,
  ): Pick<SpeechState, 'highlightStart' | 'highlightEnd'> {
    const chunk = this.chunks[index] ?? ''
    const absoluteStart = this.chunkStarts[index] ?? 0
    const through = spokenThroughAtRatio(chunk, ratio)
    return {
      highlightStart: absoluteStart,
      highlightEnd: absoluteStart + through,
    }
  }

  private snapshot(
    status: SpeechState['status'],
    highlight?: Pick<SpeechState, 'highlightStart' | 'highlightEnd'>,
  ): SpeechState {
    const start = this.chunkStarts[this.index] ?? 0
    const end = start + (this.chunks[this.index]?.length ?? 0)
    const fallback = this.progressiveHighlight(this.index, 0)
    return {
      status,
      index: this.index,
      total: this.chunks.length,
      chunkStart: start,
      chunkEnd: end,
      highlightStart: highlight?.highlightStart ?? fallback.highlightStart,
      highlightEnd: highlight?.highlightEnd ?? fallback.highlightEnd,
      spokenText: this.spokenText,
    }
  }

  private emit(state: SpeechState): void {
    this.state = state
    this.onChange(state)
  }
}

function idleSpeechState(): SpeechState {
  return {
    status: 'idle',
    index: 0,
    total: 0,
    chunkStart: 0,
    chunkEnd: 0,
    highlightStart: 0,
    highlightEnd: 0,
    spokenText: '',
  }
}

function locateChunkStarts(full: string, chunks: string[]): number[] {
  const starts: number[] = []
  let cursor = 0
  for (const chunk of chunks) {
    const found = full.indexOf(chunk, cursor)
    const start = found >= 0 ? found : cursor
    starts.push(start)
    cursor = start + chunk.length
  }
  return starts
}

interface WordSpan {
  start: number
  length: number
}

function listWordSpans(text: string): WordSpan[] {
  const spans: WordSpan[] = []
  const pattern = /\S+/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) {
    spans.push({ start: match.index, length: match[0].length })
  }
  return spans
}

function wordSpanAt(text: string, index: number): WordSpan {
  const spans = listWordSpans(text)
  if (spans.length === 0) {
    return { start: 0, length: Math.max(1, text.length) }
  }
  const clamped = Math.min(Math.max(0, index), Math.max(0, text.length - 1))
  for (let i = spans.length - 1; i >= 0; i -= 1) {
    const span = spans[i]!
    if (clamped >= span.start) return span
  }
  return spans[0]!
}

/** Rough English TTS duration used until the audio element reports a real one. */
function estimateSpeechSeconds(text: string, rate: number): number {
  const safeRate = Math.max(0.5, rate || 1)
  return Math.max(0.75, text.replace(/\s+/g, ' ').trim().length / (13 * safeRate))
}

function clampIndex(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Map playback ratio → character end using a speech-weighted timeline
 * (chars + extra pause after punctuation), then snap to the current word end.
 */
function spokenThroughAtRatio(text: string, ratio: number): number {
  if (!text) return 0
  if (ratio >= 0.999) return text.length

  const units = speechUnits(text)
  if (units.length === 0) return Math.floor(text.length * Math.min(1, Math.max(0, ratio)))

  const total = units.reduce((sum, unit) => sum + unit.weight, 0)
  let remaining = Math.min(0.999, Math.max(0, ratio)) * total

  for (const unit of units) {
    if (remaining <= unit.weight) {
      const frac = unit.weight <= 0 ? 1 : remaining / unit.weight
      const local = Math.max(1, Math.ceil(unit.length * Math.min(1, Math.max(0, frac))))
      return snapToWordEnd(text, unit.start + local)
    }
    remaining -= unit.weight
  }

  return text.length
}

interface SpeechUnit {
  start: number
  length: number
  weight: number
}

function speechUnits(text: string): SpeechUnit[] {
  const spans = listWordSpans(text)
  return spans.map((span, index) => {
    const word = text.slice(span.start, span.start + span.length)
    const nextBreak = text.slice(
      span.start + span.length,
      spans[index + 1]?.start ?? text.length,
    )
    // Base cost by letters; punctuation after the word adds pause time.
    let weight = Math.max(1, word.replace(/[^A-Za-z0-9']/g, '').length)
    weight += Math.min(8, (nextBreak.match(/[,;:]/g) ?? []).length * 2.5)
    weight += Math.min(14, (nextBreak.match(/[.!?…]/g) ?? []).length * 5)
    weight += 0.8 // small gap between words
    return { start: span.start, length: span.length, weight }
  })
}

function snapToWordEnd(text: string, end: number): number {
  if (end <= 0) return 0
  if (end >= text.length) return text.length
  const span = wordSpanAt(text, Math.max(0, end - 1))
  return span.start + span.length
}

function clampRate(rate: number): number {
  // HTMLAudioElement playbackRate floors around 0.5 in Chromium.
  return Math.min(1.5, Math.max(0.5, rate))
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}
