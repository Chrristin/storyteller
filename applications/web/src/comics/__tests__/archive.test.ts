import { execFileSync } from "node:child_process"
import { createWriteStream } from "node:fs"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ZipFile } from "yazl"

import {
  escapeTarPattern,
  isPageEntry,
  readComicArchive,
  readZipArchive,
  sniffArchive,
  sortPageEntries,
} from "../archive"

let dir: string
let page1: Buffer
let page2: Buffer

function hasBsdtar(): boolean {
  try {
    execFileSync("bsdtar", ["--version"])
    return true
  } catch {
    return false
  }
}

async function makeZip(path: string, entries: [string, Buffer][]) {
  const zip = new ZipFile()
  for (const [name, data] of entries) zip.addBuffer(data, name)
  zip.end()
  await new Promise<void>((resolve, reject) => {
    const out = createWriteStream(path)
    out.on("close", resolve)
    out.on("error", reject)
    zip.outputStream.pipe(out)
  })
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "comics-test-"))
  const png = (color: string) =>
    sharp({
      create: { width: 20, height: 30, channels: 3, background: color },
    })
      .png()
      .toBuffer()
  page1 = await png("#ff0000")
  page2 = await png("#0000ff")
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe("page entry helpers", () => {
  it("keeps images and drops macOS and hidden files", () => {
    expect(isPageEntry("001.jpg")).toBe(true)
    expect(isPageEntry("folder/002.PNG")).toBe(true)
    expect(isPageEntry("__MACOSX/001.jpg")).toBe(false)
    expect(isPageEntry(".hidden/001.jpg")).toBe(false)
    expect(isPageEntry("ComicInfo.xml")).toBe(false)
  })

  it("sorts pages in natural order", () => {
    expect(sortPageEntries(["p10.jpg", "p2.jpg", "p1.jpg"])).toEqual([
      "p1.jpg",
      "p2.jpg",
      "p10.jpg",
    ])
  })

  it("escapes glob characters for bsdtar", () => {
    expect(escapeTarPattern("a[1]*?.jpg")).toBe("a\\[1\\]\\*\\?.jpg")
  })
})

describe("readComicArchive with a zip", () => {
  it("returns the page count and the first page, whatever the extension", async () => {
    // a zip named like a cbr, which is common
    const path = join(dir, "fake.cbr")
    await makeZip(path, [
      ["10.png", page2],
      ["02.png", page2],
      ["01.png", page1],
      ["ComicInfo.xml", Buffer.from("<ComicInfo/>")],
      ["__MACOSX/01.png", page2],
    ])
    expect(await sniffArchive(path)).toBe("zip")
    const info = await readComicArchive(path)
    expect(info.pageCount).toBe(3)
    expect(info.firstPage?.equals(page1)).toBe(true)
  })

  it("reads the same zip through the yauzl fallback", async () => {
    const path = join(dir, "fallback.cbz")
    await makeZip(path, [
      ["02.png", page2],
      ["01.png", page1],
    ])
    const info = await readZipArchive(path)
    expect(info.pageCount).toBe(2)
    expect(info.firstPage?.equals(page1)).toBe(true)
  })

  it("reads a zip whose pages sit flat and in a folder alike", async () => {
    const flat = join(dir, "flat.cbz")
    await makeZip(flat, [
      ["Title 021 (2026) (Digital) 02101.jpg", page1],
      ["Title 021 (2026) (Digital) 02102.jpg", page2],
    ])
    const folder = join(dir, "folder.cbz")
    await makeZip(folder, [
      ["Title 019/Title 019 00001.jpg", page1],
      ["Title 019/Title 019 00002.jpg", page2],
    ])
    for (const path of [flat, folder]) {
      const info = await readComicArchive(path)
      expect(info.pageCount).toBe(2)
      expect(info.firstPage?.equals(page1)).toBe(true)
    }
  })

  it("gives no cover for an archive without images", async () => {
    const path = join(dir, "empty.cbz")
    await makeZip(path, [["notes.txt", Buffer.from("hi")]])
    expect(await readComicArchive(path)).toEqual({
      pageCount: 0,
      firstPage: null,
    })
  })

  it("throws for a file that is not an archive", async () => {
    const path = join(dir, "broken.cbz")
    await writeFile(path, "this is not an archive")
    await expect(readComicArchive(path)).rejects.toThrow()
  })
})

describe.skipIf(!hasBsdtar())("readComicArchive through bsdtar", () => {
  it("reads a non-zip archive, including a page name with brackets", async () => {
    const src = join(dir, "src")
    await mkdir(src)
    await writeFile(join(src, "[01] cover.png"), page1)
    await writeFile(join(src, "02.png"), page2)
    const path = join(dir, "other.cbr")
    execFileSync("bsdtar", ["-cf", path, "-C", src, "[01] cover.png", "02.png"])
    expect(await sniffArchive(path)).toBe("other")
    const info = await readComicArchive(path)
    expect(info.pageCount).toBe(2)
    expect(info.firstPage?.equals(page1)).toBe(true)
  })
})
