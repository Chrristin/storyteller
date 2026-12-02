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

let scanning: Promise<ComicScanResult> | null = null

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
  scanning ??= runScan(root).finally(() => {
    scanning = null
  })
  return scanning
}

async function runScan(root: string): Promise<ComicScanResult> {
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

  for (const full of files) {
    const relativePath = relative(root, full)
    const filename = relativePath.split("/").pop() ?? relativePath
    seen.add(relativePath)
    try {
      const stats = await stat(full)
      const existing = known.get(relativePath)
      if (
        existing &&
        existing.sizeBytes === stats.size &&
        existing.mtimeMs === Math.floor(stats.mtimeMs) &&
        !existing.missing
      ) {
        result.unchanged++
        continue
      }

      const parsed = parseComicFilename(filename)
      let pageCount: number | null = null
      let coverPath: string | null = existing?.coverPath ?? null
      try {
        const archive = await readComicArchive(full)
        pageCount = archive.pageCount
        if (archive.firstPage) {
          const coverFilename = coverNameFor(relativePath)
          const ok = await writeCover(coverFilename, archive.firstPage)
          coverPath = ok ? coverFilename : null
        }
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
