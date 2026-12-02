import { withHasPermission } from "@/auth/auth"
import { listComicSeries } from "@/database/comics"

export const dynamic = "force-dynamic"

/**
 * @summary List the comic titles
 * @desc One entry per title (series), with how many comics it has and the
 *       comic whose cover stands for it. Empty when comics are not set up.
 */
export const GET = withHasPermission("bookRead", { allowBasicAuth: true })(
  async () => Response.json({ series: await listComicSeries() }),
)
