import { createHash } from "node:crypto"
import { type Dirent } from "node:fs"
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises"
import { join, relative } from "node:path"

import sharp from "sharp"

import {
  type Comic,
  getAllComics,
  setComicsMissing,
  upsertComic,
} from "@/database/comics"
import { COMICS_DIR, COMIC_COVERS_DIR } from "@/directories"
import { logger } from "@/logging"

import { readComicArchive } from "./archive"
import { comicFormat, isComicFile, parseComicFilename } from "./filename"

/**
 * Walks the comics folder and keeps the comic table in step with it. Files are
 * only ever read. A file is read again only when its size or modified time
 * changed, so a rescan of a settled folder is cheap. Files that vanish are
 * marked missing, not deleted, so they come back on their own.
 */

export type ComicScanResult = {
  found: number
  added: number
  updated: number
  unchanged: number
  missing: number
  failed: number
}

const COVER_WIDTH = 400

/** Folders to skip: hidden ones and NAS system folders such as @eaDir. */
function isSkippedName(name: string): boolean {
  return name.startsWith(".") || name.startsWith("@") || name === "#recycle"
}

async function listComicFiles(root: string): Promise<string[]> {
  const files: string[] = []
  const pending = [root]
  while (pending.length > 0) {
    const dir = pending.pop()!
    let entries: Dirent[]
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (err) {
      logger.warn({ msg: "Could not read comics folder", dir, err })
      continue
    }
    for (const entry of entries) {
      if (isSkippedName(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) pending.push(full)
      else if (
        (entry.isFile() || entry.isSymbolicLink()) &&
        isComicFile(entry.name)
      ) {
        files.push(full)
      }
    }
  }
  return files.sort()
}

/** Cover file name, derived from the path so it is stable across rescans. */
function coverNameFor(relativePath: string): string {
  return `${createHash("sha1").update(relativePath).digest("hex").slice(0, 20)}.jpg`
}

export function comicCoverPath(coverFilename: string): string {
  return join(COMIC_COVERS_DIR, coverFilename)
}

async function writeCover(
  coverFilename: string,
  firstPage: Buffer,
): Promise<boolean> {
  try {
    const jpeg = await sharp(firstPage)
      .rotate()
      .resize({ width: COVER_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer()
    await mkdir(COMIC_COVERS_DIR, { recursive: true })
    await writeFile(comicCoverPath(coverFilename), jpeg)
    return true
  } catch (err) {
    logger.warn({ msg: "Could not make a comic cover", coverFilename, err })
    return false
  }
}

export type ComicScanState = {
  running: boolean
  startedAt: string | null
  total: number
  done: number
  current: string | null
  last: (ComicScanResult & { finishedAt: string }) | null
}

declare global {
  // Next.js builds the startup code and the API routes as separate bundles, so
  // anything they share has to live on globalThis, like the other schedulers.
  // eslint-disable-next-line no-var
  var comicScanStateInstance: ComicScanState | undefined
  // eslint-disable-next-line no-var
  var comicScanPromise: Promise<ComicScanResult> | null | undefined
}

/** What the scan is doing, for the status endpoint. */
export const comicScanState: ComicScanState =
  (globalThis.comicScanStateInstance ??= {
    running: false,
    startedAt: null,
    total: 0,
    done: 0,
    current: null,
    last: null,
  })

const FILE_TIMEOUT_MS = 60_000
const SLOW_FILE_MS = 5_000
const PROGRESS_EVERY = 20

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`took longer than ${Math.round(ms / 1000)} seconds`))
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Runs one scan. A scan already running is reused, not started twice. */
export function scanComics(
  root: string | null = COMICS_DIR,
): Promise<ComicScanResult> {
  if (!root) {
    return Promise.resolve({
      found: 0,
      added: 0,
      updated: 0,
      unchanged: 0,
      missing: 0,
      failed: 0,
    })
  }
  globalThis.comicScanPromise ??= runScan(root).finally(() => {
    globalThis.comicScanPromise = null
  })
  return globalThis.comicScanPromise
}

async function runScan(root: string): Promise<ComicScanResult> {
  comicScanState.running = true
  comicScanState.startedAt = new Date().toISOString()
  comicScanState.total = 0
  comicScanState.done = 0
  comicScanState.current = null
  try {
    const result = await scanFolder(root)
    comicScanState.last = { ...result, finishedAt: new Date().toISOString() }
    return result
  } finally {
    comicScanState.running = false
    comicScanState.current = null
  }
}

async function scanFolder(root: string): Promise<ComicScanResult> {
  const result: ComicScanResult = {
    found: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    missing: 0,
    failed: 0,
  }

  try {
    await stat(root)
  } catch (err) {
    logger.warn({
      msg: "The comics folder cannot be read, so comics were not scanned",
      root,
      err,
    })
    return result
  }

  const known = new Map<string, Comic>(
    (await getAllComics()).map((comic) => [comic.relativePath, comic]),
  )
  const seen = new Set<string>()
  const files = await listComicFiles(root)
  result.found = files.length
  comicScanState.total = files.length
  logger.info({ msg: "Comics scan started", root, files: files.length })

  for (const full of files) {
    const relativePath = relative(root, full)
    const filename = relativePath.split("/").pop() ?? relativePath
    seen.add(relativePath)
    comicScanState.current = relativePath
    if (comicScanState.done > 0 && comicScanState.done % PROGRESS_EVERY === 0) {
      logger.info({
        msg: "Comics scan progress",
        done: comicScanState.done,
        of: files.length,
        next: relativePath,
      })
    }
    const fileStarted = Date.now()
    try {
      const stats = await stat(full)
      const existing = known.get(relativePath)
      const parts = relativePath.split("/")
      const parsed = parseComicFilename(
        filename,
        parts.length > 1 ? parts[0] : null,
      )
      if (
        existing &&
        existing.sizeBytes === stats.size &&
        existing.mtimeMs === Math.floor(stats.mtimeMs) &&
        !existing.missing &&
        // a file that could not be read last time is tried again, so a one-off
        // stall or a restart does not leave it without a cover for good
        !(existing.pageCount === null && existing.coverPath === null)
      ) {
        // The archive is not read again, but a change in how names are
        // grouped still reaches comics that are already known.
        if (
          existing.seriesKey !== parsed.seriesKey ||
          existing.seriesTitle !== parsed.seriesTitle ||
          existing.volume !== parsed.volume ||
          existing.issueNumber !== parsed.issueNumber
        ) {
          await upsertComic({
            relativePath,
            filename,
            format: comicFormat(filename),
            title: parsed.title,
            seriesTitle: parsed.seriesTitle,
            seriesKey: parsed.seriesKey,
            volume: parsed.volume,
            issueNumber: parsed.issueNumber,
            subtitle: parsed.subtitle,
            pageCount: existing.pageCount,
            sizeBytes: stats.size,
            mtimeMs: Math.floor(stats.mtimeMs),
            coverPath: existing.coverPath,
          })
          result.updated++
        } else {
          result.unchanged++
        }
        continue
      }
      let pageCount: number | null = null
      let coverPath: string | null = existing?.coverPath ?? null
      try {
        // reading the pages and making the cover share one time limit
        const read = await withTimeout(
          (async () => {
            const archive = await readComicArchive(full)
            if (!archive.firstPage) {
              return { pageCount: archive.pageCount, cover: null }
            }
            const coverFilename = coverNameFor(relativePath)
            const ok = await writeCover(coverFilename, archive.firstPage)
            return {
              pageCount: archive.pageCount,
              cover: ok ? coverFilename : null,
            }
          })(),
          FILE_TIMEOUT_MS,
        )
        pageCount = read.pageCount
        if (read.cover) coverPath = read.cover
      } catch (err) {
        // The file is still listed and downloadable, just without a cover
        logger.warn({ msg: "Could not read comic archive", full, err })
        result.failed++
      }

      await upsertComic({
        relativePath,
        filename,
        format: comicFormat(filename),
        title: parsed.title,
        seriesTitle: parsed.seriesTitle,
        seriesKey: parsed.seriesKey,
        volume: parsed.volume,
        issueNumber: parsed.issueNumber,
        subtitle: parsed.subtitle,
        pageCount,
        sizeBytes: stats.size,
        mtimeMs: Math.floor(stats.mtimeMs),
        coverPath,
      })
      if (existing) result.updated++
      else result.added++
    } catch (err) {
      logger.warn({ msg: "Could not scan comic", full, err })
      result.failed++
    } finally {
      comicScanState.done++
      const took = Date.now() - fileStarted
      if (took > SLOW_FILE_MS) {
        logger.info({
          msg: "Slow comic file",
          file: relativePath,
          seconds: Math.round(took / 1000),
        })
      }
    }
  }

  const gone = [...known.values()].filter(
    (comic) => !seen.has(comic.relativePath) && !comic.missing,
  )
  if (gone.length > 0) {
    await setComicsMissing(
      gone.map((comic) => comic.uuid),
      true,
    )
    result.missing = gone.length
  }

  logger.info({ msg: "Comics scan finished", ...result })
  return result
}

/** Removes cover files that no comic row points at any more. */
export async function pruneComicCovers(): Promise<void> {
  const keep = new Set(
    (await getAllComics()).flatMap((comic) =>
      comic.coverPath ? [comic.coverPath] : [],
    ),
  )
  let names: string[]
  try {
    names = await readdir(COMIC_COVERS_DIR)
  } catch {
    return
  }
  for (const name of names) {
    if (!keep.has(name)) await rm(comicCoverPath(name), { force: true })
  }
}
