import { describe, expect, it } from "vitest"

import {
  comicCountLabel,
  comicCoverUrl,
  comicIssueColumns,
  comicNumberSize,
  comicTitleColumns,
} from "./comics"

describe("comics helpers", () => {
  it("builds the cover address on the server", () => {
    expect(comicCoverUrl("https://books.example.com/", "abc")).toBe(
      "https://books.example.com/api/v2/comics/abc/cover",
    )
  })

  it("counts issues in the singular and plural", () => {
    expect(comicCountLabel(1)).toBe("1 issue")
    expect(comicCountLabel(9)).toBe("9 issues")
  })

  it("uses three title columns and three cover columns on a phone", () => {
    expect(comicTitleColumns(390)).toBe(3)
    expect(comicIssueColumns(390)).toBe(3)
    expect(comicTitleColumns(1000)).toBeGreaterThan(3)
    expect(comicIssueColumns(1000)).toBeGreaterThan(3)
  })

  it("keeps short numbers large and shrinks long ones, never tiny", () => {
    const short = comicNumberSize("19", 104)
    // "V12" still fits at full size, four characters do not
    expect(comicNumberSize("V12", 104)).toBe(short)
    expect(comicNumberSize("1234", 104)).toBeLessThan(short)
    expect(comicNumberSize("1234567", 40)).toBeGreaterThanOrEqual(16)
    // two characters never run wider than the cover
    expect(short * 2 * 0.62).toBeLessThanOrEqual(104)
  })
})
