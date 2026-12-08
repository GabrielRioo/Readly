export type BookFormat = 'epub' | 'pdf' | 'txt'

export interface ReadingLocation {
  chapterIndex: number
  page: number
  scrollRatio: number
}

export interface ReadingBookmark {
  sectionIndex: number
  startOffset: number
  length: number
  quote: string
  updatedAt: number
}

/** Visual page ribbon — where reading stopped on this section (scroll ratio). */
export interface PageRibbonMarker {
  sectionIndex: number
  scrollRatio: number
  updatedAt: number
}

export interface BookRecord {
  id: string
  title: string
  format: BookFormat
  fileName: string
  size: number
  addedAt: number
  progress: number
  location: ReadingLocation
  bookmark?: ReadingBookmark | null
  pageRibbon?: PageRibbonMarker | null
  coverBlob?: Blob | null
  blob: Blob
}

export interface BookSummary {
  id: string
  title: string
  format: BookFormat
  fileName: string
  size: number
  addedAt: number
  progress: number
  coverBlob?: Blob | null
}

export interface ReaderSection {
  index: number
  title: string
  html: string
  text: string
}

export interface OpenedReader {
  id: string
  title: string
  format: BookFormat
  sectionCount: number
  sectionTitles: string[]
  location: ReadingLocation
  bookmark: ReadingBookmark | null
  pageRibbon: PageRibbonMarker | null
  progress: number
  section: ReaderSection
}
