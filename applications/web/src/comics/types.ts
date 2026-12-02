/** What the comics API returns, shared by the web pages and the API client. */

export type ComicSeriesEntry = {
  seriesKey: string
  seriesTitle: string
  count: number
  /** The comic whose cover stands for the title. */
  coverUuid: string
}

export type ComicListEntry = {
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
  comics: ComicListEntry[]
}
