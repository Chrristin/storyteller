import assert from "node:assert"

import { describe, it } from "vitest"

import { type Feed, toAtomXml } from "@storyteller-platform/opds"
import { parseFeed } from "@storyteller-platform/opds/validate"

import { setupTestDb } from "@/__tests__/harness/testDb"
import { upsertComic } from "@/database/comics"
import { type BuildContext } from "@/opds/builders"
import { buildComicSeriesFeed, buildComicsNav } from "@/opds/comics"
import { type UUID } from "@/uuid"

const viewer = {
  id: "11111111-1111-1111-1111-111111111111" as UUID,
  permissions: { bookRead: true, bookList: true },
}

const context = (overrides: Partial<BuildContext> = {}): BuildContext => ({
  version: "v1",
  viewer,
  formats: ["readaloud", "ebook", "audiobook"],
  sort: { field: "title", direction: "asc" },
  pageSize: null,
  page: 1,
  params: new URLSearchParams(),
  ...overrides,
})

async function seedComic(
  filename: string,
  seriesTitle: string,
  seriesKey: string,
  position: { volume?: number; issue?: number },
  cover = true,
) {
  await upsertComic({
    relativePath: filename,
    filename,
    format: filename.split(".").pop() ?? "cbz",
    title: filename.replace(/\.[a-z]+$/, ""),
    seriesTitle,
    seriesKey,
    volume: position.volume ?? null,
    issueNumber: position.issue ?? null,
    subtitle: null,
    pageCount: 24,
    sizeBytes: 1000,
    mtimeMs: 1,
    coverPath: cover ? `${filename}.jpg` : null,
  })
}

const assertValidV2 = (feed: Feed | null) => {
  assert.ok(feed)
  const result = parseFeed(feed.serialize())
  assert.ok(
    result.ok,
    `v2 feed failed validation: ${JSON.stringify(result.ok ? [] : result.errors)}`,
  )
}

describe("OPDS comics", () => {
  it("lists one entry per title, with a count, and the issues inside", async () => {
    using _ctx = setupTestDb()
    await seedComic("Batman 010.cbz", "Batman", "batman", { issue: 10 })
    await seedComic("Batman 002.cbz", "Batman", "batman", { issue: 2 })
    await seedComic("Batman v01.cbr", "Batman", "batman", { volume: 1 })
    await seedComic("Saga 001.cbz", "Saga", "saga", { issue: 1 }, false)

    const nav = await buildComicsNav(context())
    const navXml = toAtomXml(nav)
    assert.match(navXml, /Batman/)
    assert.match(navXml, /Saga/)
    assert.match(navXml, /\/opds\/v1\/comics\/batman/)
    assert.match(navXml, /thr:count="3"/)

    const feed = await buildComicSeriesFeed(context(), "batman")
    assert.ok(feed)
    // volumes first, then issues in number order (2 before 10)
    assert.deepStrictEqual(
      feed.publications?.map((p) => p.metadata.title.getTranslation()),
      ["Batman v01", "Batman 002", "Batman 010"],
    )
    const xml = toAtomXml(feed)
    assert.match(xml, /\/api\/v2\/comics\/[0-9a-f-]+\/file/)
    assert.match(xml, /application\/vnd\.comicbook-rar/)
    assert.match(xml, /application\/vnd\.comicbook\+zip/)
    assert.match(xml, /\/api\/v2\/comics\/[0-9a-f-]+\/cover/)
  })

  it("leaves out the cover link when there is no cover", async () => {
    using _ctx = setupTestDb()
    await seedComic("Saga 001.cbz", "Saga", "saga", { issue: 1 }, false)
    const xml = toAtomXml((await buildComicSeriesFeed(context(), "saga"))!)
    assert.doesNotMatch(xml, /\/cover/)
  })

  it("returns nothing for an unknown title", async () => {
    using _ctx = setupTestDb()
    assert.strictEqual(await buildComicSeriesFeed(context(), "nope"), null)
  })

  it("pages a long list", async () => {
    using _ctx = setupTestDb()
    for (let i = 1; i <= 5; i++) {
      await seedComic(`Batman 00${i}.cbz`, "Batman", "batman", { issue: i })
    }
    const feed = await buildComicSeriesFeed(
      context({ pageSize: 2, page: 2 }),
      "batman",
    )
    assert.deepStrictEqual(
      feed?.publications?.map((p) => p.metadata.title.getTranslation()),
      ["Batman 003", "Batman 004"],
    )
  })

  it("produces valid v2 (JSON) feeds", async () => {
    using _ctx = setupTestDb()
    await seedComic("Batman 001.cbz", "Batman", "batman", { issue: 1 })
    assertValidV2(await buildComicsNav(context({ version: "v2" })))
    assertValidV2(
      await buildComicSeriesFeed(context({ version: "v2" }), "batman"),
    )
  })
})
