/**
 * Comics listed by the server (applications/web, src/comics). The phone only
 * lists them, grouped by title; it does not read or download them.
 */

export type ComicSeriesEntry = {
  seriesKey: string
  seriesTitle: string
  count: number
  /** The comic whose cover stands for the title. */
  coverUuid: string
}

export type ComicEntry = {
  uuid: string
  title: string
  subtitle: string | null
  /** The number printed large on the cover: "V2" or "19". May be empty. */
  label: string
  format: string
  pageCount: number | null
  hasCover: boolean
}

export type ComicSeriesDetail = {
  seriesKey: string
  seriesTitle: string
  comics: ComicEntry[]
}

export function comicCoverUrl(baseUrl: string, comicUuid: string): string {
  return new URL(`/api/v2/comics/${comicUuid}/cover`, baseUrl).toString()
}

export function comicCountLabel(count: number): string {
  return `${count} ${count === 1 ? "issue" : "issues"}`
}

/** Columns for the list of titles: three on a phone, more on a wider screen. */
export function comicTitleColumns(contentWidth: number): number {
  return contentWidth < 600 ? 3 : Math.max(3, Math.floor(contentWidth / 140))
}

/** Columns for the covers of one title: three on a phone, more when wide. */
export function comicIssueColumns(contentWidth: number): number {
  return contentWidth < 600 ? 3 : Math.max(3, Math.floor(contentWidth / 130))
}

/**
 * Size of the large number on a cover. It is about half the cover's width, and
 * gets smaller for longer numbers ("V12", "125") so it never runs past the
 * cover's edge.
 */
export function comicNumberSize(label: string, coverWidth: number): number {
  const characters = Math.max(2, label.length)
  return Math.max(
    16,
    Math.min(
      Math.floor(coverWidth * 0.46),
      Math.floor((coverWidth * 0.95) / (characters * 0.62)),
    ),
  )
}
