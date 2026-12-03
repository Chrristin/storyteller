import { withHasPermission } from "@/auth/auth"
import { comicScanState, scanComics } from "@/comics/scanner"
import { COMICS_DIR } from "@/directories"
import { logger } from "@/logging"

export const dynamic = "force-dynamic"

/** Starts a scan in the background. A failure is logged, never left unhandled. */
function startScan() {
  scanComics().catch((err: unknown) => {
    logger.error({ msg: "Comics scan failed", err })
  })
}

/**
 * @summary What the comics scan is doing
 * @desc Whether a scan is running, how far it is, and the result of the last
 *       one. Open this in the browser to follow a scan. Add `?run=1` to start
 *       a scan from the browser.
 */
export const GET = withHasPermission("bookUpdate")(async (request) => {
  // ?run=1 starts a scan too, so it can be done from the address bar
  if (COMICS_DIR && request.nextUrl.searchParams.get("run") === "1") {
    startScan()
  }
  return Response.json({ enabled: COMICS_DIR !== null, ...comicScanState })
})

/**
 * @summary Scan the comics folder now
 * @desc Starts a scan and returns at once. A scan already running is reused.
 *       Follow it with GET on the same address.
 */
export const POST = withHasPermission("bookUpdate")(async () => {
  if (!COMICS_DIR) {
    return Response.json(
      { message: "STORYTELLER_COMICS_DIR is not set" },
      { status: 400 },
    )
  }
  startScan()
  return Response.json({ started: true }, { status: 202 })
})
