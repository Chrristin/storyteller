import { readFile } from "node:fs/promises"
import { basename, join } from "node:path"

import { withHasPermission } from "@/auth/auth"
import { getComic } from "@/database/comics"
import { COMIC_COVERS_DIR } from "@/directories"

export const dynamic = "force-dynamic"

type Params = Promise<{ comicId: string }>

/** @summary Get the cover image of a comic (its first page, as a JPEG) */
export const GET = withHasPermission<Params>("bookRead", {
  allowBasicAuth: true,
})(async (_request, context) => {
  const { comicId } = await context.params
  const comic = await getComic(comicId)
  if (!comic?.coverPath) return new Response(null, { status: 404 })

  try {
    // basename keeps a stored value from pointing outside the covers folder
    const data = await readFile(
      join(COMIC_COVERS_DIR, basename(comic.coverPath)),
    )
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=86400",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
})
