import {
  Contributor,
  Contributors,
  Link,
  Links,
  LocalizedString,
  Metadata,
} from "@readium/shared"

import {
  AcquisitionLink,
  Feed,
  FeedMetadata,
  OPDSPublication,
  THUMBNAIL_REL,
} from "@storyteller-platform/opds"

import { compareComics } from "@/comics/filename"
import {
  type Comic,
  listComicSeries,
  listComicsInSeries,
} from "@/database/comics"

import {
  type BuildContext,
  authenticate,
  baseFor,
  feedId,
  navFeed,
  navLink,
  pageLinks,
  resolvePagination,
  searchLinks,
} from "./builders"

/**
 * The Comics part of the OPDS catalog: a list of titles (series), and for each
 * title the comics in it, with a link to download the file and a cover. Comics
 * are not books, so they have no progress and are not part of the book search.
 */

const COMIC_MIME: Record<string, string> = {
  cbz: "application/vnd.comicbook+zip",
  cbr: "application/vnd.comicbook-rar",
  cb7: "application/x-cb7",
  cbt: "application/x-cbt",
}

export const comicsPath = (ctx: BuildContext) =>
  `${baseFor(ctx.version)}/comics`

export const comicSeriesPath = (ctx: BuildContext, seriesKey: string) =>
  `${comicsPath(ctx)}/${encodeURIComponent(seriesKey)}`

export async function buildComicsNav(ctx: BuildContext): Promise<Feed> {
  const series = await listComicSeries()
  return navFeed(
    ctx,
    "Comics",
    comicsPath(ctx),
    series.map((entry) =>
      navLink(
        ctx,
        comicSeriesPath(ctx, entry.seriesKey),
        entry.seriesTitle,
        "acquisition",
        entry.count,
      ),
    ),
    true,
  )
}

export function comicToPublication(comic: Comic) {
  const links = [
    new AcquisitionLink({
      href: `/api/v2/comics/${comic.uuid}/file`,
      rel: "acquisition",
      type: COMIC_MIME[comic.format] ?? "application/octet-stream",
    }),
  ]

  const images = comic.coverPath
    ? [
        new Link({
          href: `/api/v2/comics/${comic.uuid}/cover`,
          rels: new Set([THUMBNAIL_REL]),
          type: "image/jpeg",
          properties: authenticate(),
        }),
      ]
    : []

  const position = comic.volume ?? comic.issueNumber ?? undefined
  return new OPDSPublication({
    metadata: new Metadata({
      title: new LocalizedString(comic.title),
      identifier: `urn:uuid:${comic.uuid}`,
      typeUri: "http://schema.org/ComicIssue",
      subtitle: comic.subtitle
        ? new LocalizedString(comic.subtitle)
        : undefined,
      numberOfPages: comic.pageCount ?? undefined,
      belongsToSeries: new Contributors([
        new Contributor({
          name: new LocalizedString(comic.seriesTitle),
          position,
        }),
      ]),
    }),
    links: new Links(links),
    images: new Links(images),
  })
}

export async function buildComicSeriesFeed(
  ctx: BuildContext,
  seriesKey: string,
): Promise<Feed | null> {
  const comics = (await listComicsInSeries(seriesKey)).sort(compareComics)
  const first = comics[0]
  if (!first) return null

  const selfPath = comicSeriesPath(ctx, seriesKey)
  const pagination = resolvePagination(ctx)
  const shown = pagination
    ? comics.slice(pagination.offset, pagination.offset + pagination.pageSize)
    : comics
  const latest = comics.reduce(
    (acc, comic) => Math.max(acc, new Date(comic.updatedAt + "Z").getTime()),
    0,
  )

  return new Feed({
    metadata: new FeedMetadata({
      title: first.seriesTitle,
      identifier: feedId(selfPath),
      modified: new Date(latest || Date.now()).toISOString(),
      numberOfItems: comics.length,
      ...(pagination
        ? {
            itemsPerPage: pagination.pageSize,
            currentPage: pagination.currentPage,
          }
        : {}),
    }),
    links: new Links([
      ...pageLinks(ctx, "acquisition", selfPath, pagination, comics.length),
      ...searchLinks(ctx.version),
    ]),
    publications: shown.map(comicToPublication),
  })
}
