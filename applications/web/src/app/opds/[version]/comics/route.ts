import { buildComicsNav } from "@/opds/comics"
import { handleOpds, opdsOptions } from "@/opds/respond"

export const dynamic = "force-dynamic"

export const GET = handleOpds((ctx) => buildComicsNav(ctx))

export const OPTIONS = opdsOptions
