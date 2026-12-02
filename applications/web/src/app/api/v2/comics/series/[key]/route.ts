import { withHasPermission } from "@/auth/auth"
import { comicLabel, compareComics } from "@/comics/filename"
import { listComicsInSeries } from "@/database/comics"

export const dynamic = "force-dynamic"

type Params = Promise<{ key: string }>

/**
 * @summary List the comics of one title
 * @desc Volumes first, then issues in number order. `label` is the number
 *       shown large on the cover: "V2" for a volume, "19" for an issue.
 */
export const GET = withHasPermission<Params>("bookRead", {
  allowBasicAuth: true,
})(async (_request, context) => {
  const { key } = await context.params
  const comics = (await listComicsInSeries(decodeURIComponent(key))).sort(
    compareComics,
  )
  const first = comics[0]
  if (!first) {
    return Response.json({ message: "Title not found" }, { status: 404 })
  }
  return Response.json({
    seriesKey: first.seriesKey,
    seriesTitle: first.seriesTitle,
    comics: comics.map((comic) => ({
      uuid: comic.uuid,
      title: comic.title,
      subtitle: comic.subtitle,
      label: comicLabel(comic),
      format: comic.format,
      pageCount: comic.pageCount,
      hasCover: comic.coverPath !== null,
    })),
  })
})
