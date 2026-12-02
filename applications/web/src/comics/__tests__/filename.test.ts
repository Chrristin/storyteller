import { describe, expect, it } from "vitest"

import {
  comicLabel,
  compareComics,
  comicFormat,
  isComicFile,
  parseComicFilename,
} from "../filename"

// The file names are copied from the Media/Comics folder this feature was
// written for, so the grouping is checked against the real thing.
const REAL_NAMES = [
  "Absolute Wonder Woman v01 - The Last Amazon.cbr.cbz",
  "Batman - Bad Seeds - Gotham Central 001.cbz",
  "Batman - Bad Seeds - Gotham General 001.cbz",
  "Batman - Bad Seeds - Streets of Gotham 001.cbz",
  "Batman - Bad Seeds - Sunrise 001.cbz",
  "Batman - Bad Seeds - Sunset 001.cbz",
  "Batman - H2sh v01.cbr",
  "Batman - Superman - World's Finest - Deluxe Edition v01.cbr",
  "Batman - Superman - World's Finest v04 - Return to Kingdom Come.cbr",
  "Batman - Superman - World's Finest v06 - IMPossible.cbr",
  "Batman - Superman - World's Finest v07 - Total Eclipso.cbr",
  "Batman - Superman - World's Finest v08 - 20,000 Leagues.cbr",
  "Batman - Superman - World's Finest v09 - The Merger.cbr",
  "Batman - Superman - Worlds Finest v03 - Elementary.cbr",
  "Batman 001.cbr",
  "Batman 002.cbz",
  "Batman 015.cbz",
  "Batman by Tom King Omnibus Vol. 1.cbr",
  "Absolute Batman 019.cbz",
  "Absolute Batman 025.cbz",
  "Absolute Batman v01 - The Zoo.cbr",
  "Absolute Batman v02 - Abomination.cbr",
]

describe("parseComicFilename on real names", () => {
  const groups = new Map<string, string[]>()
  for (const name of REAL_NAMES) {
    const parsed = parseComicFilename(name)
    groups.set(parsed.seriesKey, [
      ...(groups.get(parsed.seriesKey) ?? []),
      name,
    ])
  }

  it("groups the plain Batman issues together, and not the omnibus", () => {
    expect(groups.get("batman")).toEqual([
      "Batman 001.cbr",
      "Batman 002.cbz",
      "Batman 015.cbz",
    ])
    expect(groups.get("batman by tom king omnibus")).toEqual([
      "Batman by Tom King Omnibus Vol. 1.cbr",
    ])
  })

  it("groups Absolute Batman issues and volumes into one series", () => {
    expect(groups.get("absolute batman")).toHaveLength(4)
  })

  it("treats World's Finest and Worlds Finest as the same series", () => {
    expect(groups.get("batman superman worlds finest")).toHaveLength(6)
  })

  it("keeps the Deluxe Edition as its own series", () => {
    expect(groups.get("batman superman worlds finest deluxe edition")).toEqual([
      "Batman - Superman - World's Finest - Deluxe Edition v01.cbr",
    ])
  })

  it("keeps the Bad Seeds one-shots separate", () => {
    const badSeeds = [...groups.keys()].filter((key) =>
      key.startsWith("batman bad seeds"),
    )
    expect(badSeeds).toHaveLength(5)
  })

  it("removes a double extension", () => {
    const parsed = parseComicFilename(
      "Absolute Wonder Woman v01 - The Last Amazon.cbr.cbz",
    )
    expect(parsed.seriesTitle).toBe("Absolute Wonder Woman")
    expect(parsed.volume).toBe(1)
    expect(parsed.subtitle).toBe("The Last Amazon")
  })
})

describe("parseComicFilename details", () => {
  it("reads an issue number", () => {
    expect(parseComicFilename("Batman 012.cbz")).toMatchObject({
      seriesTitle: "Batman",
      issueNumber: 12,
      volume: null,
    })
  })

  it("reads Vol. and Volume", () => {
    expect(parseComicFilename("Saga Vol. 3.cbz")).toMatchObject({
      seriesTitle: "Saga",
      volume: 3,
    })
    expect(parseComicFilename("Saga Volume 03.cbz")).toMatchObject({
      seriesTitle: "Saga",
      volume: 3,
    })
  })

  it("keeps a year in the series but drops other tags", () => {
    const parsed = parseComicFilename("Batman (2016) 012 (Digital) [Zone].cbz")
    expect(parsed.seriesTitle).toBe("Batman (2016)")
    expect(parsed.issueNumber).toBe(12)
  })

  it("reads half issues and a hash", () => {
    expect(parseComicFilename("Hellboy #1.5.cbz").issueNumber).toBe(1.5)
  })

  it("gives a file with no number its own series", () => {
    expect(parseComicFilename("The Killing Joke.cbz")).toMatchObject({
      seriesTitle: "The Killing Joke",
      volume: null,
      issueNumber: null,
    })
  })

  it("does not return an empty series for a name that is only a number", () => {
    const parsed = parseComicFilename("001.cbz")
    expect(parsed.seriesTitle).not.toBe("")
    expect(parsed.seriesKey).not.toBe("")
  })
})

describe("compareComics", () => {
  it("puts volumes first, then issues in number order", () => {
    const list = [
      { title: "Batman 10", volume: null, issueNumber: 10 },
      { title: "Batman 2", volume: null, issueNumber: 2 },
      { title: "Batman v02", volume: 2, issueNumber: null },
      { title: "Batman v01", volume: 1, issueNumber: null },
    ].sort(compareComics)
    expect(list.map((comic) => comic.title)).toEqual([
      "Batman v01",
      "Batman v02",
      "Batman 2",
      "Batman 10",
    ])
  })
})

describe("file helpers", () => {
  it("only accepts comic extensions", () => {
    expect(isComicFile("a.cbz")).toBe(true)
    expect(isComicFile("a.CBR")).toBe(true)
    expect(isComicFile(".DS_Store")).toBe(false)
    expect(isComicFile("a.epub")).toBe(false)
  })

  it("reads the last extension as the format", () => {
    expect(comicFormat("a.cbr.cbz")).toBe("cbz")
  })
})

describe("comicLabel", () => {
  it("writes volumes with a capital V and issues as plain numbers", () => {
    expect(comicLabel({ volume: 2, issueNumber: null })).toBe("V2")
    expect(comicLabel({ volume: null, issueNumber: 19 })).toBe("19")
    expect(comicLabel({ volume: null, issueNumber: 1.5 })).toBe("1.5")
    expect(comicLabel({ volume: null, issueNumber: null })).toBe("")
  })
})
