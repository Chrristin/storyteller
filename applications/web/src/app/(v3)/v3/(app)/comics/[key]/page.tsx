import { type Metadata } from "next"

import { withPageAuth } from "@v3/_/server/page-auth-wrapper"

import { ComicSeriesPage } from "./comicSeriesPage"

export const metadata: Metadata = {
  title: "Comics",
}

type ComicSeriesPageProps = {
  params: Promise<{ key: string }>
}

export default withPageAuth<ComicSeriesPageProps>(["bookList"])(async ({
  params,
}) => {
  const { key } = await params
  return <ComicSeriesPage seriesKey={decodeURIComponent(key)} />
})
