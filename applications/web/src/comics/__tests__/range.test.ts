import { describe, expect, it } from "vitest"

import { parseRange } from "../range"

describe("parseRange", () => {
  it("returns null when there is no single range, so the whole file is sent", () => {
    expect(parseRange(null, 100)).toBeNull()
    expect(parseRange("items=0-5", 100)).toBeNull()
    expect(parseRange("bytes=0-5,10-20", 100)).toBeNull()
  })

  it("reads a start and end", () => {
    expect(parseRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 })
  })

  it("reads an open end and clamps to the file", () => {
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange("bytes=90-500", 100)).toEqual({ start: 90, end: 99 })
  })

  it("reads the last n bytes", () => {
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange("bytes=-500", 100)).toEqual({ start: 0, end: 99 })
  })

  it("rejects a range outside the file", () => {
    expect(parseRange("bytes=100-110", 100)).toBe("invalid")
    expect(parseRange("bytes=20-10", 100)).toBe("invalid")
    expect(parseRange("bytes=-0", 100)).toBe("invalid")
    expect(parseRange("bytes=a-b", 100)).toBe("invalid")
  })
})
