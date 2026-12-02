/**
 * Turns a comic file name into the pieces Storyteller groups and lists by:
 * the series title, the volume or issue number, and an optional subtitle.
 * Pure on purpose, so it is easy to test against real file names.
 *
 *   "Batman 012.cbz"                          -> Batman, issue 12
 *   "Absolute Batman v01 - The Zoo.cbr"       -> Absolute Batman, volume 1, "The Zoo"
 *   "Batman by Tom King Omnibus Vol. 1.cbr"   -> Batman by Tom King Omnibus, volume 1
 *   "Absolute Wonder Woman v01 - X.cbr.cbz"   -> double extension is removed
 *   "Some One-Shot.cbz"                       -> its own series, no number
 */

export type ParsedComicName = {
  /** The name as shown in a list, without extension or tags. */
  title: string
  /** The series the file belongs to, as shown. */
  seriesTitle: string
  /** Stable key used to group files of the same series. */
  seriesKey: string
  volume: number | null
  issueNumber: number | null
  subtitle: string | null
}

const COMIC_EXTENSIONS = /\.(cbz|cbr|cb7|cbt|zip|rar)$/i

export const SUPPORTED_COMIC_EXTENSIONS = ["cbz", "cbr", "cb7", "cbt"] as const

export function isComicFile(name: string): boolean {
  return /\.(cbz|cbr|cb7|cbt)$/i.test(name)
}

/** The lowercase format of the last extension, e.g. "cbz". */
export function comicFormat(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name)
  return match?.[1]?.toLowerCase() ?? "cbz"
}

/**
 * Key for grouping: case, accents, apostrophes and punctuation do not matter,
 * so "World's Finest" and "Worlds Finest" are the same series.
 */
export function comicSeriesKey(series: string): string {
  return series
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/['’`]/g, "")
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim()
}

function stripExtensions(name: string): string {
  let result = name
  while (COMIC_EXTENSIONS.test(result)) {
    result = result.replace(COMIC_EXTENSIONS, "")
  }
  return result
}

/** Drops [tags] and (tags), but keeps a (2016) year, which tells series apart. */
function stripTags(name: string): string {
  return name
    .replaceAll(/\[[^\]]*\]/g, " ")
    .replaceAll(/\(([^)]*)\)/g, (whole, inner: string) =>
      /^\s*(19|20)\d{2}\s*$/.test(inner) ? whole : " ",
    )
    .replaceAll(/\s+/g, " ")
    .trim()
}

function cleanSeries(series: string): string {
  return series
    .replaceAll(/\s+/g, " ")
    .replace(/[\s\-–—:,]+$/, "")
    .trim()
}

const VOLUME_PATTERN =
  /^(?<series>.*?)[\s_-]+(?:v|vol\.?|volume)\s*(?<volume>\d{1,3})(?:\s*[-–—:]\s*(?<subtitle>.+))?$/i

const ISSUE_PATTERN = /^(?<series>.*?)[\s_-]*#?(?<issue>\d{1,4}(?:\.\d)?)$/

/** "3 - DC KO #2": the number before the first dash is the reading order. */
const ORDER_PREFIX = /^\s*(?<order>\d{1,4})\s*-\s*\S/

/**
 * A comic inside a subfolder belongs to one title named after the folder, in
 * the order given by the number at the start of its file name.
 */
function parseInFolder(
  filename: string,
  folder: string,
): ParsedComicName | null {
  const seriesTitle = cleanSeries(stripTags(folder))
  const base = stripTags(stripExtensions(filename))
  const order = ORDER_PREFIX.exec(base)?.groups?.["order"]
  if (!seriesTitle || order === undefined) return null
  return {
    title: base,
    seriesTitle,
    seriesKey: comicSeriesKey(seriesTitle),
    volume: null,
    issueNumber: Number.parseInt(order, 10),
    subtitle: null,
  }
}

export function parseComicFilename(
  filename: string,
  folder?: string | null,
): ParsedComicName {
  if (folder) {
    const inFolder = parseInFolder(filename, folder)
    if (inFolder) return inFolder
  }
  // "Batman 016 (2026)": a year after the number is a tag, not part of the
  // title. A year before it ("Batman (2016) 012") stays, it tells series apart.
  const base = stripTags(stripExtensions(filename)).replace(
    /(\d)\s*\((?:19|20)\d{2}\)$/,
    "$1",
  )

  const volumeMatch = VOLUME_PATTERN.exec(base)
  if (volumeMatch?.groups?.["series"]) {
    const series = cleanSeries(volumeMatch.groups["series"])
    if (series) {
      const volume = Number.parseInt(volumeMatch.groups["volume"] ?? "", 10)
      return {
        title: base,
        seriesTitle: series,
        seriesKey: comicSeriesKey(series),
        volume,
        issueNumber: null,
        subtitle: volumeMatch.groups["subtitle"]?.trim() || null,
      }
    }
  }

  const issueMatch = ISSUE_PATTERN.exec(base)
  if (issueMatch?.groups?.["series"]) {
    const series = cleanSeries(issueMatch.groups["series"])
    if (series) {
      return {
        title: base,
        seriesTitle: series,
        seriesKey: comicSeriesKey(series),
        volume: null,
        issueNumber: Number.parseFloat(issueMatch.groups["issue"] ?? ""),
        subtitle: null,
      }
    }
  }

  const series = cleanSeries(base) || filename
  return {
    title: base || filename,
    seriesTitle: series,
    seriesKey: comicSeriesKey(series) || comicSeriesKey(filename),
    volume: null,
    issueNumber: null,
    subtitle: null,
  }
}

/**
 * Order inside one series: volumes first, then issues, then everything else by
 * title. Numbers sort as numbers, so 2 comes before 10.
 */
export function compareComics(
  a: { volume: number | null; issueNumber: number | null; title: string },
  b: { volume: number | null; issueNumber: number | null; title: string },
): number {
  const rank = (comic: typeof a) =>
    comic.volume !== null ? 0 : comic.issueNumber !== null ? 1 : 2
  const byRank = rank(a) - rank(b)
  if (byRank !== 0) return byRank
  if (a.volume !== null && b.volume !== null && a.volume !== b.volume) {
    return a.volume - b.volume
  }
  if (
    a.issueNumber !== null &&
    b.issueNumber !== null &&
    a.issueNumber !== b.issueNumber
  ) {
    return a.issueNumber - b.issueNumber
  }
  return a.title.localeCompare(b.title, undefined, { numeric: true })
}

/**
 * The number printed large on a cover in the grid: "V2" for a volume, "19" or
 * "1.5" for an issue, and nothing for a file with no number.
 */
export function comicLabel(comic: {
  volume: number | null
  issueNumber: number | null
}): string {
  if (comic.volume !== null) return `V${comic.volume}`
  if (comic.issueNumber !== null) return String(comic.issueNumber)
  return ""
}
