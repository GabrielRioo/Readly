import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { usePreferences } from '../../hooks/usePreferences.ts'
import { useSpeech } from '../../hooks/useSpeech.ts'
import {
  recheckTranslation,
  rememberTranslation,
  shouldUseSentenceContext,
  type RecheckOption,
} from '../../services/translationService.ts'
import { TranslationRecheckDialog } from '../../components/TranslationRecheckDialog.tsx'
import {
  deleteVocabularyEntry,
  findVocabularyEntry,
  findVocabularyEntryForSelection,
  getVocabularyEntry,
  saveVocabularyEntry,
  updateVocabularyContext,
  updateVocabularyTranslation,
} from '../../services/vocabularyStorage.ts'
import { nextReaderTheme, readerThemes } from '../../theme/readerThemes.ts'
import type { ReadingRulerMode } from '../../types/preferences.ts'
import type { ReaderNavigationState } from '../../types/readerNavigation.ts'
import type { VocabularyRecord } from '../../types/vocabulary.ts'
import { hasVocabularyLocation } from '../../types/vocabulary.ts'
import {
  clearLookupHighlight,
  getLookupMarkLocation,
  getLookupMarkRect,
  getVocabularyMarkRect,
  highlightRangeIn,
  highlightSelectionIn,
  promoteLookupToBookmark,
  readerPlainText,
  readerContentScrollMax,
  readerScrollRatio,
  scrollToBookmarkMark,
  scrollToRatio,
  scrollToVocabularyMark,
  sentenceWindowAroundLookup,
  sentenceWindowAroundVocabulary,
  textLineSpanAtOffset,
  vocabularyIdFromTarget,
} from '../../utils/readerDom.ts'
import { alignNormalizedToRaw, rawSpanFromNormalized } from '../../utils/speechAlign.ts'
import { errorMessage, formatPercent, wordRangeAtPoint } from '../../utils/text.ts'
import { AudioBar } from './components/AudioBar.tsx'
import { PageRibbonBookmark } from './components/PageRibbonBookmark.tsx'
import { usePageTurnEdges } from './hooks/usePageTurnEdges.ts'
import { usePenHoverLookup } from './hooks/usePenHoverLookup.ts'
import { PageTranslationView } from './components/PageTranslationView.tsx'
import { SelectionPreview } from './components/SelectionPreview.tsx'
import { ReaderBody } from './components/ReaderBody.tsx'
import { ReaderFooter } from './components/ReaderFooter.tsx'
import { ReaderOptionsMenu } from './components/ReaderOptionsMenu.tsx'
import { ReaderToolbar } from './components/ReaderToolbar.tsx'
import { ReadingBrightnessOverlay } from './components/ReadingBrightnessOverlay.tsx'
import { ReadingRuler } from './components/ReadingRuler.tsx'
import { TranslationSheet } from './components/TranslationSheet.tsx'
import { TtsHighlightOverlay } from './components/TtsHighlightOverlay.tsx'
import { usePageTranslation } from './hooks/usePageTranslation.ts'

interface RecheckSession {
  source: string
  current: string
  status: 'loading' | 'ready' | 'error'
  options: RecheckOption[]
  error: string | null
  apply: (translation: string) => void
  applySentence?: (translation: string) => void
}
import { useReaderDocument } from './hooks/useReaderDocument.ts'
import { useReadingClock } from './hooks/useReadingClock.ts'
import { useRemainingChapter } from './hooks/useRemainingChapter.ts'
import { useReadingScroll } from './hooks/useReadingScroll.ts'
import { useRulerMarginScroll } from './hooks/useRulerMarginScroll.ts'
import { useSectionVocabulary } from './hooks/useSectionVocabulary.ts'
import { useTextGestures } from './hooks/useTextGestures.ts'
import { useTextLookup } from './hooks/useTextLookup.ts'
import { useTouchSelectionPreview } from './hooks/useTouchSelectionPreview.ts'

const rulerCycle: ReadingRulerMode[] = ['off', 'bar', 'focus']

export function ReaderPage() {
  const { bookId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { preferences, update } = usePreferences()
  const reader = useReaderDocument(bookId)
  useReadingClock(reader.book?.id, reader.book?.title, reader.status === 'ready')
  const lookup = useTextLookup()
  const speech = useSpeech(preferences.speechRate, preferences.voiceURI)
  const theme = readerThemes[preferences.theme]
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const clearLookupRef = useRef(lookup.clear)
  clearLookupRef.current = lookup.clear
  const pendingFocusRef = useRef<ReaderNavigationState['focusVocabulary'] | null>(
    (location.state as ReaderNavigationState | null)?.focusVocabulary ?? null,
  )
  const focusHandledRef = useRef(false)
  const ignoreSelectionRef = useRef(false)
  const [lookupAnchor, setLookupAnchor] = useState<DOMRect | null>(null)
  const [rulerTop, setRulerTop] = useState(120)
  const [rulerBand, setRulerBand] = useState(36)
  const [ribbonExpanded, setRibbonExpanded] = useState(false)
  const [ttsAutoScroll, setTtsAutoScroll] = useState(true)
  const [recheck, setRecheck] = useState<RecheckSession | null>(null)
  const [edgeHint, setEdgeHint] = useState<'prev' | 'next' | null>(null)
  const sectionKey = reader.section ? `${reader.book?.id ?? ''}:${reader.section.index}` : ''
  const pageTranslation = usePageTranslation()
  const vocabulary = useSectionVocabulary(reader.book?.id, reader.section?.index)
  const scrollerRef = useReadingScroll(sectionKey, () => reader.ratioRef.current, (ratio) => {
    void reader.persistRatio(ratio)
  })
  const selectionPreview = useTouchSelectionPreview(scrollerRef, reader.status === 'ready')
  const remainingLabel = useRemainingChapter(scrollerRef, reader.section?.text ?? '')

  const clampRulerTop = useCallback(
    (value: number) => {
      const scroller = scrollerRef.current
      const max = scroller ? scroller.clientHeight - rulerBand - 8 : window.innerHeight - rulerBand
      return Math.min(Math.max(8, value), Math.max(8, max))
    },
    [rulerBand, scrollerRef],
  )

  useRulerMarginScroll(
    scrollerRef,
    bodyRef,
    preferences.readingRuler,
    rulerTop,
    setRulerTop,
    clampRulerTop,
    reader.status === 'ready' && pageTranslation.shownMode === 'off',
  )

  const syncRibbonAtScroll = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const max = readerContentScrollMax(scroller)
    const ratio = max <= 0 ? 0 : Math.min(1, scroller.scrollTop / max)
    void reader.setPageRibbonMarker(ratio)
  }, [reader, scrollerRef])

  useEffect(() => {
    pageTranslation.clear()
  }, [sectionKey, pageTranslation.clear])

  const closeLookup = useCallback(() => {
    clearLookupHighlight(bodyRef.current)
    clearLookupRef.current()
    setLookupAnchor(null)
  }, [])

  const refreshLookupAnchor = useCallback(() => {
    const body = bodyRef.current
    if (!body) {
      setLookupAnchor(null)
      return
    }
    const fromLookup = getLookupMarkRect(body)
    if (fromLookup) {
      setLookupAnchor(fromLookup)
      return
    }
    const entryId = lookup.entryId
    setLookupAnchor(entryId ? getVocabularyMarkRect(body, entryId) : null)
  }, [lookup.entryId])

  useEffect(() => {
    if (!(location.state as ReaderNavigationState | null)?.focusVocabulary) return
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  function openLookup(text: string) {
    const body = bodyRef.current
    const book = reader.book
    const window = selectionWindow(body, text)
    refreshLookupAnchor()
    if (!book) {
      lookup.lookup(text, window)
      return
    }
    const fromMark = body ? getLookupMarkLocation(body) : null
    const location = fromMark
      ? { sectionIndex: reader.section?.index ?? 0, startOffset: fromMark.startOffset, length: fromMark.length }
      : undefined
    void findVocabularyEntryForSelection(book.id, text, location).then((entry) => {
      if (entry) lookup.lookup(text, { saved: true, entryId: entry.id, ...window })
      else lookup.lookup(text, window)
    })
  }

  useTextGestures(scrollerRef, reader.status === 'ready', {
    onSelection: (text, range) => {
      if (ignoreSelectionRef.current) return
      const body = bodyRef.current
      if (body) {
        if (range && body.contains(range.commonAncestorContainer)) highlightRangeIn(body, range)
        else highlightSelectionIn(body)
      }
      openLookup(text)
    },
  })

  usePenHoverLookup(
    bodyRef,
    reader.status === 'ready' && pageTranslation.shownMode === 'off',
    (word, x, y) => {
      const body = bodyRef.current
      if (!body) return
      if (lookup.request?.text.toLowerCase() === word.toLowerCase()) return
      const range = wordRangeAtPoint(x, y, body)
      if (!range || range.toString() !== word) return
      ignoreSelectionRef.current = true
      window.setTimeout(() => {
        ignoreSelectionRef.current = false
      }, 700)
      if (!highlightRangeIn(body, range)) {
        ignoreSelectionRef.current = false
        return
      }
      openLookup(word)
    },
  )

  useEffect(() => {
    if (!lookup.request) {
      setLookupAnchor(null)
      return
    }
    refreshLookupAnchor()
    const onViewportChange = () => refreshLookupAnchor()
    window.addEventListener('resize', onViewportChange)
    const scroller = scrollerRef.current
    scroller?.addEventListener('scroll', onViewportChange, { passive: true })
    return () => {
      window.removeEventListener('resize', onViewportChange)
      scroller?.removeEventListener('scroll', onViewportChange)
    }
  }, [lookup.request, refreshLookupAnchor, scrollerRef])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || reader.status !== 'ready') return

    const openEntry = (entryId: string) => {
      ignoreSelectionRef.current = true
      window.getSelection()?.removeAllRanges()
      clearLookupHighlight(bodyRef.current)
      const body = bodyRef.current
      setLookupAnchor(body ? getVocabularyMarkRect(body, entryId) : null)
      const entry = vocabulary.entries.find((item) => item.id === entryId)
      if (entry) {
        lookup.openSaved(entry, savedLookupWindow(body, entry))
        return
      }
      void getVocabularyEntry(entryId).then((found) => {
        if (!found) return
        lookup.openSaved(found, savedLookupWindow(body, found))
      })
    }

    const onPointerDown = (event: PointerEvent) => {
      if (vocabularyIdFromTarget(event.target)) ignoreSelectionRef.current = true
    }

    const onClick = (event: MouseEvent) => {
      const entryId = vocabularyIdFromTarget(event.target)
      if (!entryId) return
      event.preventDefault()
      openEntry(entryId)
    }

    scroller.addEventListener('pointerdown', onPointerDown)
    scroller.addEventListener('click', onClick)
    return () => {
      scroller.removeEventListener('pointerdown', onPointerDown)
      scroller.removeEventListener('click', onClick)
    }
  }, [lookup, reader.status, scrollerRef, vocabulary.entries])

  useEffect(() => {
    const focus = pendingFocusRef.current
    if (!focus || !reader.book || !reader.section || reader.sectionStatus !== 'ready') return
    if (focusHandledRef.current) return

    if (reader.section.index !== focus.sectionIndex) {
      void reader.goTo(focus.sectionIndex)
      return
    }

    if (vocabulary.status !== 'ready') return

    focusHandledRef.current = true
    pendingFocusRef.current = null

    let cancelled = false
    const timer = window.setTimeout(() => {
      void getVocabularyEntry(focus.entryId).then((entry) => {
        if (cancelled || !entry) return
        const scroller = scrollerRef.current
        const body = bodyRef.current
        if (scroller && body) scrollToVocabularyMark(scroller, body, entry.id)
        lookup.openSaved(entry, savedLookupWindow(body, entry))
        if (scroller) void reader.persistRatio(readerScrollRatio(scroller))
      })
    }, 40)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    lookup,
    reader,
    reader.book,
    reader.section,
    reader.sectionStatus,
    scrollerRef,
    vocabulary.entries,
    vocabulary.status,
  ])

  useEffect(() => {
    if (lookup.status !== 'ready' || !lookup.saved || !lookup.entryId) return
    if (!lookup.request?.context && !lookup.request?.after) return
    void updateVocabularyContext(
      lookup.entryId,
      lookup.request.context,
      lookup.sentenceTranslation ?? undefined,
      lookup.request.after,
    ).then((updated) => {
      if (updated) vocabulary.upsertLocal(updated)
    })
  }, [
    lookup.entryId,
    lookup.request?.after,
    lookup.request?.context,
    lookup.saved,
    lookup.sentenceTranslation,
    lookup.status,
    vocabulary.upsertLocal,
  ])

  const themeStyle = {
    background: theme.background,
    color: theme.text,
    '--reader-selection': theme.selection,
    '--reader-bookmark': theme.accent,
    '--reader-vocab': theme.vocab,
    '--reader-tts': theme.accent,
  }

  const ttsDomSpans = useMemo(() => {
    const mode = preferences.ttsFollowMode
    if (mode === 'off' || speech.status === 'idle') return null
    const body = bodyRef.current
    if (!body) return null
    const raw = readerPlainText(body)
    const aligned = alignNormalizedToRaw(raw)

    if (mode === 'line') {
      const focusNorm =
        speech.highlightEnd > speech.highlightStart
          ? Math.max(speech.highlightStart, speech.highlightEnd - 1)
          : speech.chunkStart
      const focusRaw = rawSpanFromNormalized(aligned.map, focusNorm, focusNorm + 1)
      const line = focusRaw ? textLineSpanAtOffset(body, focusRaw.start) : null
      if (!line) return null
      return { mode, chunk: null, spoken: line }
    }

    const chunk =
      speech.chunkEnd > speech.chunkStart
        ? rawSpanFromNormalized(aligned.map, speech.chunkStart, speech.chunkEnd)
        : null
    const spoken =
      speech.highlightEnd > speech.highlightStart
        ? rawSpanFromNormalized(aligned.map, speech.highlightStart, speech.highlightEnd)
        : null
    if (!chunk && !spoken) return null
    return { mode, chunk, spoken }
  }, [
    preferences.ttsFollowMode,
    speech.chunkEnd,
    speech.chunkStart,
    speech.highlightEnd,
    speech.highlightStart,
    speech.spokenText,
    speech.status,
    reader.section?.index,
    reader.sectionStatus,
  ])

  usePageTurnEdges(scrollerRef, sectionKey, {
    blocked: lookup.request !== null,
    canPrev: (reader.section?.index ?? 0) > 0,
    canNext: Boolean(
      reader.section && reader.book && reader.section.index < reader.book.sectionCount - 1,
    ),
    onArm: setEdgeHint,
    onPrev: () => {
      const index = reader.section?.index ?? 0
      if (index <= 0) return
      speech.stop()
      clearLookupRef.current()
      setEdgeHint(null)
      void reader.goTo(index - 1)
    },
    onNext: () => {
      const section = reader.section
      const book = reader.book
      if (!section || !book || section.index >= book.sectionCount - 1) return
      speech.stop()
      clearLookupRef.current()
      setEdgeHint(null)
      void reader.goTo(section.index + 1)
    },
  })

  if (reader.status === 'loading') {
    return (
      <Box className="reader-surface" sx={{ ...themeStyle, minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (reader.status === 'error' || !reader.book || !reader.section) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h2" sx={{ mb: 1 }}>
          Não abriu.
        </Typography>
        <Typography sx={{ mb: 2 }}>{reader.error ?? 'Livro indisponível.'}</Typography>
        <Button variant="contained" onClick={() => navigate('/')}>
          Voltar
        </Button>
      </Box>
    )
  }

  const book = reader.book
  const section = reader.section
  const sheetOpen = lookup.request !== null
  const translationPlacement = preferences.translationPlacement
  const sectionBookmark =
    book.bookmark &&
    book.bookmark.sectionIndex === section.index &&
    typeof book.bookmark.startOffset === 'number'
      ? book.bookmark
      : null
  const selectionBookmarked = Boolean(
    lookup.request &&
      sectionBookmark &&
      sectionBookmark.quote === lookup.request.text &&
      sectionBookmark.length > 0,
  )
  const focusVocabularyId =
    lookup.request?.origin === 'vocabulary' ? lookup.entryId : pendingFocusRef.current?.entryId

  function toggleChapterAudio() {
    if (speech.status === 'playing') speech.pause()
    else if (speech.status === 'paused') speech.resume()
    else {
      setTtsAutoScroll(true)
      const plain = readerPlainText(bodyRef.current)
      const aligned = alignNormalizedToRaw(plain)
      void speech.speak(aligned.normalized || section.text)
    }
  }

  function speakSelection() {
    const scroller = scrollerRef.current
    const lockedTop = scroller?.scrollTop ?? 0
    setTtsAutoScroll(false)
    void speech.speak(lookup.request?.text ?? '').finally(() => {
      if (scroller) scroller.scrollTop = lockedTop
    })
  }

  function jumpToReadingStop() {
    const scroller = scrollerRef.current
    const body = bodyRef.current
    if (!scroller) return
    const ribbon = book.pageRibbon
    if (ribbon && ribbon.sectionIndex === section.index) {
      scrollToRatio(scroller, ribbon.scrollRatio, 'smooth')
      return
    }
    if (sectionBookmark && body) scrollToBookmarkMark(scroller, body)
    else if (ribbon && ribbon.sectionIndex !== section.index) {
      void (async () => {
        await reader.goTo(ribbon.sectionIndex)
        window.setTimeout(() => {
          const nextScroller = scrollerRef.current
          if (nextScroller) scrollToRatio(nextScroller, ribbon.scrollRatio, 'smooth')
        }, 60)
      })()
    }
  }

  function togglePageRibbon() {
    if (ribbonExpanded) {
      setRibbonExpanded(false)
      return
    }
    syncRibbonAtScroll()
    setRibbonExpanded(true)
  }

  function moveTo(index: number) {
    speech.stop()
    closeLookup()
    void reader.goTo(index)
  }

  function toggleBookmark() {
    const scroller = scrollerRef.current
    const body = bodyRef.current
    if (!body) return

    if (selectionBookmarked) {
      void reader.setBookmark(null)
      return
    }

    const placed = promoteLookupToBookmark(body)
    if (!placed) return
    void reader.setBookmark(placed)
    syncRibbonAtScroll()
    setRibbonExpanded(true)
    if (scroller) {
      scrollToBookmarkMark(scroller, body)
      void reader.persistRatio(readerScrollRatio(scroller))
    }
  }

  async function toggleSave() {
    if (!lookup.request || !lookup.translation) return

    if (lookup.saved) {
      const id = lookup.entryId ?? (await findVocabularyEntry(book.id, lookup.request.text))?.id
      if (!id) {
        lookup.markUnsaved()
        return
      }
      await deleteVocabularyEntry(id)
      vocabulary.removeLocal(id)
      lookup.markUnsaved()
      if (lookup.request.origin === 'vocabulary') closeLookup()
      return
    }

    const body = bodyRef.current
    const fromMark = body ? getLookupMarkLocation(body) : null
    const existing = vocabulary.entries.find((entry) => entry.id === lookup.entryId)
    const location = fromMark
      ? {
          sectionIndex: section.index,
          startOffset: fromMark.startOffset,
          length: fromMark.length,
        }
      : existing && hasVocabularyLocation(existing)
        ? {
            sectionIndex: existing.sectionIndex,
            startOffset: existing.startOffset,
            length: existing.length,
          }
        : undefined

    const context =
      lookup.request.context ||
      (body && shouldUseSentenceContext(lookup.request.text)
        ? sentenceWindowAroundLookup(body).sentence ?? undefined
        : undefined)

    try {
      const saved: VocabularyRecord = await saveVocabularyEntry({
        source: lookup.request.text,
        translation: lookup.translation,
        bookId: book.id,
        bookTitle: book.title,
        location,
        context,
        contextTranslation: lookup.sentenceTranslation ?? undefined,
        contextAfter: lookup.request.after,
      })
      clearLookupHighlight(body)
      vocabulary.upsertLocal(saved)
      lookup.markSaved(saved.id)
      syncRibbonAtScroll()
      setRibbonExpanded(true)
    } catch {
      // ignore save failures for personal offline use
    }
  }

  function startRecheck(input: {
    source: string
    current: string
    sentence?: string
    context?: string
    before?: string
    after?: string
    apply: (translation: string) => void
    applySentence?: (translation: string) => void
  }) {
    setRecheck({
      source: input.source,
      current: input.current,
      status: 'loading',
      options: [],
      error: null,
      apply: input.apply,
      applySentence: input.applySentence,
    })
    void recheckTranslation({
      text: input.source,
      current: input.current,
      sentence: input.sentence,
      context: input.context,
      before: input.before,
      after: input.after,
    })
      .then((result) => {
        setRecheck((session) =>
          session && session.source === input.source && session.current === input.current
            ? { ...session, status: 'ready', options: result.options, error: null }
            : session,
        )
      })
      .catch((caught: unknown) => {
        setRecheck((session) =>
          session
            ? {
                ...session,
                status: 'error',
                error: errorMessage(caught, 'Não foi possível checar agora.'),
              }
            : session,
        )
      })
  }

  const canJumpToStop = Boolean(
    (book.pageRibbon && book.pageRibbon.sectionIndex === section.index) ||
      sectionBookmark ||
      (book.pageRibbon && book.pageRibbon.sectionIndex !== section.index),
  )

  const translationPanel =
    sheetOpen && lookup.request ? (
      <TranslationSheet
        theme={theme}
        translation={lookup.translation}
        meanings={lookup.meanings}
        sentenceTranslation={lookup.sentenceTranslation}
        status={lookup.status}
        error={lookup.error}
        saved={lookup.saved}
        bookmarked={selectionBookmarked}
        placement={translationPlacement}
        anchorRect={lookupAnchor}
        onClose={closeLookup}
        onBookmark={toggleBookmark}
        onSpeak={speakSelection}
        onSave={() => void toggleSave()}
        onRecheck={() => {
          if (!lookup.request || !lookup.translation) return
          const request = lookup.request
          const current = lookup.translation
          void startRecheck({
            source: request.text,
            current,
            sentence: lookup.sentenceTranslation ?? undefined,
            context: request.context,
            before: request.before,
            after: request.after,
            apply: (translation) => {
              lookup.replaceTranslation(translation)
              void rememberTranslation(request.text, translation, {
                context: request.context,
                before: request.before,
                after: request.after,
              })
              if (!lookup.saved || !lookup.entryId) return
              const entryId = lookup.entryId
              void updateVocabularyTranslation(entryId, translation).then((updated) => {
                if (updated) vocabulary.upsertLocal(updated)
              })
            },
            applySentence: (sentence) => {
              lookup.replaceSentence(sentence)
              void rememberTranslation(request.text, current, {
                context: request.context,
                before: request.before,
                after: request.after,
                sentenceTranslation: sentence,
              })
              if (!lookup.saved || !lookup.entryId) return
              void updateVocabularyContext(lookup.entryId, request.context, sentence, request.after).then(
                (updated) => {
                  if (updated) vocabulary.upsertLocal(updated)
                },
              )
            },
          })
        }}
      />
    ) : null

  return (
    <Box
      className="reader-surface"
      sx={{ ...themeStyle, height: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      <ReaderToolbar
        title={book.title}
        theme={theme}
        playing={speech.status === 'playing'}
        rulerMode={preferences.readingRuler}
        onBack={() => {
          speech.stop()
          navigate('/')
        }}
        onToggleSpeech={toggleChapterAudio}
        onTheme={() => update({ theme: nextReaderTheme(preferences.theme) })}
        onCycleRuler={() => {
          const index = rulerCycle.indexOf(preferences.readingRuler)
          const next = rulerCycle[(index + 1) % rulerCycle.length] ?? 'off'
          update({ readingRuler: next })
        }}
        optionsMenu={
          <ReaderOptionsMenu
            theme={theme}
            brightness={preferences.readingBrightness}
            pageTranslationMode={preferences.pageTranslationMode}
            canJumpToStop={canJumpToStop}
            pageTranslated={pageTranslation.shownMode !== 'off'}
            pageTranslateBusy={pageTranslation.status === 'loading'}
            onBrightness={(value) => update({ readingBrightness: value })}
            onPageTranslationMode={(mode) => update({ pageTranslationMode: mode })}
            onJumpToReadingStop={jumpToReadingStop}
            onTranslatePage={() => {
              if (pageTranslation.shownMode !== 'off') {
                pageTranslation.clear()
                return
              }
              const body = bodyRef.current
              if (!body) return
              const mode =
                preferences.pageTranslationMode === 'off' ? 'inline' : preferences.pageTranslationMode
              void pageTranslation.translateSection(body, section.text, mode)
            }}
          />
        }
      />
      {translationPlacement === 'top' && translationPanel}
      <Box
        sx={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box
          ref={scrollerRef}
          sx={{
            flex: 1,
            overflow: 'auto',
            minHeight: 0,
            overscrollBehavior: 'none',
            WebkitOverflowScrolling: 'touch',
            touchAction: 'manipulation',
            position: 'relative',
          }}
        >
          {reader.sectionStatus === 'loading' && (
            <Typography sx={{ px: 2.5, pt: 2, color: theme.muted }}>Abrindo trecho…</Typography>
          )}
          {reader.error && (
            <Typography sx={{ px: 2.5, pt: 2 }} color="error">
              {reader.error}
            </Typography>
          )}
          {pageTranslation.status === 'ready' &&
          pageTranslation.shownMode !== 'off' &&
          pageTranslation.paragraphs.length > 0 ? (
            <PageTranslationView
              mode={pageTranslation.shownMode}
              paragraphs={pageTranslation.paragraphs}
              fontSize={preferences.fontSize}
              lineHeight={preferences.lineHeight}
              kindle={theme.id === 'kindle'}
              onRecheck={(paragraphIndex, sentenceIndex) => {
                const sentence = pageTranslation.paragraphs[paragraphIndex]?.[sentenceIndex]
                if (!sentence) return
                const paragraph = pageTranslation.paragraphs[paragraphIndex] ?? []
                const previousParagraph = pageTranslation.paragraphs[paragraphIndex - 1]
                const before =
                  paragraph[sentenceIndex - 1]?.original ??
                  previousParagraph?.[previousParagraph.length - 1]?.original
                const after =
                  paragraph[sentenceIndex + 1]?.original ??
                  pageTranslation.paragraphs[paragraphIndex + 1]?.[0]?.original
                void startRecheck({
                  source: sentence.original,
                  current: sentence.translation,
                  before,
                  after,
                  apply: (translation) => {
                    pageTranslation.replaceSentence(paragraphIndex, sentenceIndex, translation)
                    void rememberTranslation(sentence.original, translation, { before, after })
                  },
                })
              }}
            />
          ) : (
            <ReaderBody
              ref={bodyRef}
              html={section.html}
              fontSize={preferences.fontSize}
              lineHeight={preferences.lineHeight}
              kindle={theme.id === 'kindle'}
              bookmark={sectionBookmark}
              vocabulary={vocabulary.entries}
              focusVocabularyId={focusVocabularyId}
            />
          )}
          {pageTranslation.status === 'loading' && (
            <Typography sx={{ px: 2.5, pb: 2, color: theme.muted }}>Traduzindo esta página…</Typography>
          )}
          {pageTranslation.status === 'error' && pageTranslation.error && (
            <Typography sx={{ px: 2.5, pb: 2 }} color="error">
              {pageTranslation.error}
            </Typography>
          )}
          <Box className="reader-end-spacer" aria-hidden sx={{ height: 'var(--reader-end-space, 45vh)' }} />
          <TtsHighlightOverlay
            bodyRef={bodyRef}
            scrollerRef={scrollerRef}
            autoScroll={ttsAutoScroll && preferences.ttsFollowMode !== 'off'}
            active={Boolean(ttsDomSpans) && speech.status !== 'idle'}
            chunkStart={ttsDomSpans?.chunk?.start ?? 0}
            chunkLength={ttsDomSpans?.chunk?.length ?? 0}
            spokenStart={ttsDomSpans?.spoken?.start ?? 0}
            spokenLength={ttsDomSpans?.spoken?.length ?? 0}
            chunkColor={
              ttsDomSpans?.mode === 'line'
                ? 'transparent'
                : theme.id === 'kindle'
                  ? 'rgba(42, 42, 42, 0.08)'
                  : `color-mix(in srgb, ${theme.accent} 12%, transparent)`
            }
            spokenColor={
              theme.id === 'kindle'
                ? 'rgba(42, 42, 42, 0.2)'
                : `color-mix(in srgb, ${theme.accent} 34%, transparent)`
            }
          />
        </Box>
        <PageRibbonBookmark
          sectionIndex={section.index}
          marker={book.pageRibbon}
          expanded={ribbonExpanded}
          accent={theme.accent}
          onToggle={togglePageRibbon}
        />
        {edgeHint && (
          <Box
            sx={{
              position: 'absolute',
              top: '42%',
              left: edgeHint === 'prev' ? 10 : 'auto',
              right: edgeHint === 'next' ? 10 : 'auto',
              zIndex: 6,
              pointerEvents: 'none',
              px: 1.1,
              py: 0.6,
              borderRadius: 999,
              bgcolor: 'rgba(20,20,20,0.78)',
              color: '#fff',
              fontSize: 12,
              lineHeight: 1.3,
            }}
          >
            Toque de novo
          </Box>
        )}
        <ReadingRuler
          scrollerRef={scrollerRef}
          mode={preferences.readingRuler}
          handle={preferences.readingRulerHandle}
          accent={theme.accent}
          top={rulerTop}
          onTopChange={(value) => setRulerTop(clampRulerTop(value))}
          onBandChange={setRulerBand}
        />
      </Box>
      {speech.error && (
        <Alert severity="warning" onClose={speech.clearError} sx={{ mx: 1.5, mb: 1 }}>
          {speech.error}
        </Alert>
      )}
      {speech.status !== 'idle' && (
        <AudioBar
          theme={theme}
          index={speech.index}
          total={speech.total}
          rate={preferences.speechRate}
          paused={speech.status === 'paused'}
          onPause={speech.pause}
          onResume={speech.resume}
          onStop={speech.stop}
          onRate={(rate) => update({ speechRate: rate })}
        />
      )}
      {translationPlacement === 'bottom' && translationPanel}
      {selectionPreview && <SelectionPreview preview={selectionPreview} />}
      {translationPlacement === 'popup' && translationPanel}
      <ReaderFooter
        theme={theme}
        progressLabel={formatPercent(book.progress)}
        remainingLabel={remainingLabel}
        fontSize={preferences.fontSize}
        canPrev={section.index > 0}
        canNext={section.index < book.sectionCount - 1}
        titles={book.sectionTitles}
        sectionIndex={section.index}
        sectionCount={book.sectionCount}
        onFont={(size) => update({ fontSize: size })}
        onPrev={() => moveTo(section.index - 1)}
        onNext={() => moveTo(section.index + 1)}
        onPick={moveTo}
      />
      <ReadingBrightnessOverlay strength={preferences.readingBrightness} />
      {recheck && (
        <TranslationRecheckDialog
          open
          source={recheck.source}
          current={recheck.current}
          status={recheck.status}
          options={recheck.options}
          error={recheck.error}
          onClose={() => setRecheck(null)}
          onChoose={(option) => {
            if (option.kind === 'sentence') recheck.applySentence?.(option.text)
            else recheck.apply(option.text)
            setRecheck(null)
          }}
        />
      )}
    </Box>
  )
}

function selectionWindow(
  body: HTMLElement | null,
  text: string,
): { context?: string; before?: string; after?: string } {
  if (!body) return {}
  const window = sentenceWindowAroundLookup(body)
  return {
    context: shouldUseSentenceContext(text) ? window.sentence ?? undefined : undefined,
    before: window.before,
    after: window.after,
  }
}

function savedLookupWindow(
  body: HTMLElement | null,
  entry: VocabularyRecord,
): { context?: string; before?: string; after?: string } {
  const live = body ? sentenceWindowAroundVocabulary(body, entry.id) : { sentence: null }
  const liveContext = shouldUseSentenceContext(entry.source) ? live.sentence ?? undefined : undefined
  return {
    context: liveContext ?? entry.context,
    before: live.before,
    after: live.after ?? entry.contextAfter,
  }
}
