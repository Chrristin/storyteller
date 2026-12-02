import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import { join, resolve, sep } from "node:path"
import { Readable } from "node:stream"

import contentDisposition from "content-disposition"

import { withHasPermission } from "@/auth/auth"
import { parseRange } from "@/comics/range"
import { getComic } from "@/database/comics"
import { COMICS_DIR } from "@/directories"

export const dynamic = "force-dynamic"

type Params = Promise<{ comicId: string }>

const MIME: Record<string, string> = {
  cbz: "application/vnd.comicbook+zip",
  cbr: "application/vnd.comicbook-rar",
}

/**
 * @summary Download a comic file
 * @desc Serves the CBZ or CBR as it is on disk. Supports resumable downloads
 *       through the HTTP Range header.
 */
export const GET = withHasPermission<Params>("bookRead", {
  allowBasicAuth: true,
})(async (request, context) => {
  const { comicId } = await context.params
  const comic = await getComic(comicId)
  if (!comic || comic.missing || !COMICS_DIR) {
    return Response.json({ message: "Comic not found" }, { status: 404 })
  }

  const root = resolve(COMICS_DIR)
  const filepath = resolve(join(root, comic.relativePath))
  if (!filepath.startsWith(root + sep)) {
    return Response.json({ message: "Comic not found" }, { status: 404 })
  }

  let size: number
  try {
    size = (await stat(filepath)).size
  } catch {
    return Response.json({ message: "Comic not found" }, { status: 404 })
  }

  const range = parseRange(request.headers.get("Range"), size)
  if (range === "invalid") {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${size}` },
    })
  }

  const start = range?.start ?? 0
  const end = range?.end ?? size - 1
  const stream = createReadStream(filepath, { start, end })
  // a reader that stops downloading is not an error
  stream.on("error", () => {})

  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: range ? 206 : 200,
    headers: {
      "Content-Disposition": contentDisposition(comic.filename),
      "Content-Type": MIME[comic.format] ?? "application/octet-stream",
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    },
  })
})
