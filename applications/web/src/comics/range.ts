/** Reads "bytes=a-b", "bytes=a-" and "bytes=-n"; null when it is not one range. */
export function parseRange(
  header: string | null,
  size: number,
): { start: number; end: number } | null | "invalid" {
  if (!header?.startsWith("bytes=") || header.includes(",")) return null
  const [startText = "", endText = ""] = header.slice(6).trim().split("-")
  let start: number
  let end: number
  if (startText === "") {
    const suffix = Number.parseInt(endText, 10)
    if (Number.isNaN(suffix) || suffix <= 0) return "invalid"
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number.parseInt(startText, 10)
    end = endText === "" ? size - 1 : Number.parseInt(endText, 10)
  }
  if (Number.isNaN(start) || Number.isNaN(end)) return "invalid"
  if (start > end || start >= size) return "invalid"
  return { start, end: Math.min(end, size - 1) }
}
