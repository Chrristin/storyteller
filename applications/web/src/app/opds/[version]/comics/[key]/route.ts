import { buildComicSeriesFeed } from "@/opds/comics"
import { handleOpds, opdsOptions } from "@/opds/respond"

export const dynamic = "force-dynamic"

export const GET = handleOpds((ctx, params) =>
  buildComicSeriesFeed(ctx, decodeURIComponent(params["key"] ?? "")),
)

export const OPTIONS = opdsOptions
