import { createWriteStream } from "node:fs"
import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ZipFile } from "yazl"

import { setupTestDb } from "@/__tests__/harness/testDb"
import {
  countComics,
  getAllComics,
  listComicSeries,
  listComicsInSeries,
  upsertComic,
} from "@/database/comics"

import { comicScanState, scanComics } from "../scanner"

let root: string
let page: Buffer

async function makeCbz(path: string, name = "001.png") {
  await mkdir(join(path, ".."), { recursive: true })
  const zip = new ZipFile()
  zip.addBuffer(page, name)
  zip.addBuffer(page, "002.png")
  zip.end()
  await new Promise<void>((resolve, reject) => {
    const out = createWriteStream(path)
    out.on("close", resolve)
    out.on("error", reject)
    zip.outputStream.pipe(out)
  })
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "comics-scan-"))
  page = await sharp({
    create: { width: 40, height: 60, channels: 3, background: "#336699" },
  })
    .png()
    .toBuffer()
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

describe("scanComics", () => {
  it("lists comics, groups them, skips junk, and notices removals", async () => {
    using _ctx = setupTestDb()

    await makeCbz(join(root, "Batman 001.cbz"))
    await makeCbz(join(root, "Batman 002.cbr")) // a zip with a cbr name
    await makeCbz(join(root, "Absolute Batman v01 - The Zoo.cbz"))
    await makeCbz(join(root, "Nested", "Saga 003.cbz"))
    await makeCbz(join(root, "@eaDir", "Thumb 001.cbz"))
    await writeFile(join(root, ".DS_Store"), "junk")
    await writeFile(join(root, "notes.txt"), "not a comic")

    const first = await scanComics(root)
    expect(first).toMatchObject({ found: 4, added: 4, failed: 0 })
    expect(await countComics()).toBe(4)

    const series = await listComicSeries()
    expect(series.map((entry) => [entry.seriesTitle, entry.count])).toEqual([
      ["Absolute Batman", 1],
      ["Batman", 2],
      ["Saga", 1],
    ])

    const batman = await listComicsInSeries("batman")
    expect(batman.map((comic) => comic.filename).sort()).toEqual([
      "Batman 001.cbz",
      "Batman 002.cbr",
    ])
    expect(batman[0]?.pageCount).toBe(2)
    expect(batman[0]?.coverPath).toMatch(/\.jpg$/)

    // a second scan of an unchanged folder reads nothing again
    const second = await scanComics(root)
    expect(second).toMatchObject({ found: 4, unchanged: 4, added: 0 })

    // a changed file is read again
    const changed = new Date(Date.now() + 60_000)
    await utimes(join(root, "Batman 001.cbz"), changed, changed)
    expect(await scanComics(root)).toMatchObject({ updated: 1, unchanged: 3 })

    // a removed file is marked missing, and returns when the file does
    await rm(join(root, "Nested", "Saga 003.cbz"))
    expect(await scanComics(root)).toMatchObject({ missing: 1 })
    expect(await countComics()).toBe(3)
    await makeCbz(join(root, "Nested", "Saga 003.cbz"))
    await scanComics(root)
    expect(await countComics()).toBe(4)
    expect((await getAllComics()).length).toBe(4)
  })

  it("groups a subfolder into one title, in reading order", async () => {
    using _ctx = setupTestDb()
    const dir = await mkdtemp(join(tmpdir(), "comics-folder-"))
    await makeCbz(join(dir, "DC KO", "2 - DC KO #1 Chronological.cbr"))
    await makeCbz(join(dir, "DC KO", "1 - Omega Act Chronological.cbr"))
    await scanComics(dir)
    const series = await listComicSeries()
    expect(series.map((entry) => [entry.seriesTitle, entry.count])).toEqual([
      ["DC KO", 2],
    ])
    const comics = await listComicsInSeries("dc ko")
    expect(comics.map((comic) => comic.issueNumber).sort()).toEqual([1, 2])
    await rm(dir, { recursive: true, force: true })
  })

  it("does nothing when there is no comics folder", async () => {
    using _ctx = setupTestDb()
    expect(await scanComics(null)).toMatchObject({ found: 0 })
    expect(await scanComics(join(root, "does-not-exist"))).toMatchObject({
      found: 0,
    })
  })

  it("still lists a file it cannot open, without a cover", async () => {
    using _ctx = setupTestDb()
    const dir = await mkdtemp(join(tmpdir(), "comics-bad-"))
    await writeFile(join(dir, "Broken 001.cbz"), "not an archive")
    const result = await scanComics(dir)
    expect(result).toMatchObject({ added: 1, failed: 1 })
    const [comic] = await getAllComics()
    expect(comic?.coverPath).toBeNull()
    await rm(dir, { recursive: true, force: true })
  })

  it("reads a file again when it could not be read before", async () => {
    using _ctx = setupTestDb()
    const dir = await mkdtemp(join(tmpdir(), "comics-retry-"))
    const file = join(dir, "Absolute Batman 021.cbz")
    await makeCbz(file)
    // a row as a stalled first scan leaves it: known, but no pages and no cover
    const stats = await stat(file)
    await upsertComic({
      relativePath: "Absolute Batman 021.cbz",
      filename: "Absolute Batman 021.cbz",
      format: "cbz",
      title: "Absolute Batman 021",
      seriesTitle: "Absolute Batman",
      seriesKey: "absolute batman",
      volume: null,
      issueNumber: 21,
      subtitle: null,
      pageCount: null,
      sizeBytes: stats.size,
      mtimeMs: Math.floor(stats.mtimeMs),
      coverPath: null,
    })
    const result = await scanComics(dir)
    expect(result).toMatchObject({ updated: 1, unchanged: 0, failed: 0 })
    const [comic] = await getAllComics()
    expect(comic?.pageCount).toBe(2)
    expect(comic?.coverPath).toMatch(/\.jpg$/)
    // once it has a cover, a rescan leaves it alone
    expect(await scanComics(dir)).toMatchObject({ unchanged: 1, updated: 0 })
    await rm(dir, { recursive: true, force: true })
  })

  it("reports its progress and the result of the last scan", async () => {
    using _ctx = setupTestDb()
    const dir = await mkdtemp(join(tmpdir(), "comics-state-"))
    await makeCbz(join(dir, "Saga 001.cbz"))
    await makeCbz(join(dir, "Saga 002.cbz"))
    const pending = scanComics(dir)
    expect(comicScanState.running).toBe(true)
    await pending
    expect(comicScanState.running).toBe(false)
    expect(comicScanState.total).toBe(2)
    expect(comicScanState.done).toBe(2)
    expect(comicScanState.last).toMatchObject({ found: 2, added: 2 })
    await rm(dir, { recursive: true, force: true })
  })

  it("keeps its state on globalThis so every bundle sees the same scan", () => {
    expect(globalThis.comicScanStateInstance).toBe(comicScanState)
  })
})
