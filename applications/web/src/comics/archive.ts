import { execFile } from "node:child_process"
import { open } from "node:fs/promises"
import { promisify } from "node:util"

import yauzl from "yauzl"

/**
 * Reads page images out of a comic archive. A CBZ is a zip and goes through
 * yauzl. Anything else (CBR is RAR, CB7 is 7-zip) goes through bsdtar, which
 * the server image installs from libarchive-tools. The format is sniffed from
 * the first bytes, not the extension: many ".cbr" files are really zips.
 */

const execFileAsync = promisify(execFile)

const IMAGE_ENTRY = /\.(jpe?g|png|webp|gif|avif)$/i
const MAX_PAGE_BYTES = 80 * 1024 * 1024
const BSDTAR_TIMEOUT_MS = 120_000

export type ArchiveKind = "zip" | "other"

export async function sniffArchive(filepath: string): Promise<ArchiveKind> {
  const handle = await open(filepath, "r")
  try {
    const head = Buffer.alloc(4)
    await handle.read(head, 0, 4, 0)
    return head[0] === 0x50 && head[1] === 0x4b ? "zip" : "other"
  } finally {
    await handle.close()
  }
}

/** True for entries that are page images, not macOS or thumbnail leftovers. */
export function isPageEntry(entryName: string): boolean {
  if (!IMAGE_ENTRY.test(entryName)) return false
  const parts = entryName.split("/")
  if (parts.some((part) => part.startsWith(".") || part === "__MACOSX")) {
    return false
  }
  return true
}

/** Natural order: page2 before page10, folders in order. */
export function sortPageEntries(names: string[]): string[] {
  return [...names].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  )
}

function openZip(filepath: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.open(
      filepath,
      { lazyEntries: true, autoClose: false },
      (err, zip) => {
        if (err) reject(err)
        else resolve(zip)
      },
    )
  })
}

async function listZip(filepath: string): Promise<string[]> {
  const zip = await openZip(filepath)
  return new Promise((resolve, reject) => {
    const names: string[] = []
    zip.on("entry", (entry: yauzl.Entry) => {
      if (!entry.fileName.endsWith("/")) names.push(entry.fileName)
      zip.readEntry()
    })
    zip.on("end", () => {
      zip.close()
      resolve(names)
    })
    zip.on("error", (error) => {
      zip.close()
      reject(error)
    })
    zip.readEntry()
  })
}

async function readZipEntry(
  filepath: string,
  entryName: string,
): Promise<Buffer> {
  const zip = await openZip(filepath)
  return new Promise((resolve, reject) => {
    let found = false
    zip.on("entry", (entry: yauzl.Entry) => {
      if (entry.fileName !== entryName) {
        zip.readEntry()
        return
      }
      found = true
      if (entry.uncompressedSize > MAX_PAGE_BYTES) {
        zip.close()
        reject(new Error("page is too large"))
        return
      }
      zip.openReadStream(entry, (err, stream) => {
        if (err) {
          zip.close()
          reject(err)
          return
        }
        const chunks: Buffer[] = []
        stream.on("data", (chunk: Buffer) => chunks.push(chunk))
        stream.on("error", (error) => {
          zip.close()
          reject(error)
        })
        stream.on("end", () => {
          zip.close()
          resolve(Buffer.concat(chunks))
        })
      })
    })
    zip.on("end", () => {
      if (!found) {
        zip.close()
        reject(new Error(`entry not found: ${entryName}`))
      }
    })
    zip.on("error", (error) => {
      zip.close()
      reject(error)
    })
    zip.readEntry()
  })
}

async function listWithBsdtar(filepath: string): Promise<string[]> {
  const { stdout } = await execFileAsync("bsdtar", ["-tf", filepath], {
    maxBuffer: 16 * 1024 * 1024,
    timeout: BSDTAR_TIMEOUT_MS,
  })
  return stdout.split("\n").filter((line) => line && !line.endsWith("/"))
}

/** bsdtar treats names as glob patterns, so special characters are escaped. */
export function escapeTarPattern(name: string): string {
  return name.replaceAll(/[\\*?[\]]/g, (char) => `\\${char}`)
}

async function readWithBsdtar(
  filepath: string,
  entryName: string,
): Promise<Buffer> {
  // -q stops after the first match, so a big archive is not read to the end
  const { stdout } = await execFileAsync(
    "bsdtar",
    ["-q", "-xOf", filepath, "--", escapeTarPattern(entryName)],
    {
      maxBuffer: MAX_PAGE_BYTES,
      encoding: "buffer",
      timeout: BSDTAR_TIMEOUT_MS,
    },
  )
  return stdout
}

export type ComicArchiveInfo = {
  pageCount: number
  firstPage: Buffer | null
}

/**
 * Page count and the first page image. The first page is the cover. An archive
 * with no readable page images gives pageCount 0 and no cover; an archive that
 * cannot be opened at all throws.
 */
export async function readComicArchive(
  filepath: string,
): Promise<ComicArchiveInfo> {
  const kind = await sniffArchive(filepath)
  const all =
    kind === "zip" ? await listZip(filepath) : await listWithBsdtar(filepath)
  const pages = sortPageEntries(all.filter(isPageEntry))
  const first = pages[0]
  if (!first) return { pageCount: 0, firstPage: null }

  const firstPage =
    kind === "zip"
      ? await readZipEntry(filepath, first)
      : await readWithBsdtar(filepath, first)
  return { pageCount: pages.length, firstPage }
}
