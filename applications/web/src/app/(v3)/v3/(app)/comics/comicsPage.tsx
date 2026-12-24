"use client"

import {
  PageContent,
  PageHeader,
  PageLayout,
  PageMain,
} from "@storyteller/web-ui/page-layout"
import { Spinner } from "@storyteller/web-ui/spinner"

import { SiteHeader } from "@v3/_/components/site-header"
import { V3Link } from "@v3/_/components/v3-link"

import { useListComicSeriesQuery } from "@/store/api"

/**
 * Comics on the server, one cover per title with its number of issues. The
 * files are read from the folder in STORYTELLER_COMICS_DIR and are also served
 * over OPDS for readers such as Chunky.
 */
export function ComicsPage() {
  const { data, isLoading, isError } = useListComicSeriesQuery()
  const series = data?.series ?? []

  return (
    <PageLayout>
      <PageMain>
        <PageHeader>
          <SiteHeader breadcrumbs={[{ label: "Comics" }]} />
        </PageHeader>
        <PageContent className="p-4">
          {isLoading ? (
            <Spinner />
          ) : isError ? (
            <p className="text-muted-foreground">
              Could not load comics from the server.
            </p>
          ) : series.length === 0 ? (
            <p className="text-muted-foreground">
              No comics on the server yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {series.map((entry) => (
                <V3Link
                  key={entry.seriesKey}
                  href={`/comics/${encodeURIComponent(entry.seriesKey)}`}
                  className="group block"
                >
                  <div className="bg-muted relative aspect-[2/3] overflow-hidden rounded-md shadow-md transition-transform group-hover:-translate-y-0.5">
                    <img
                      src={`/api/v2/comics/${entry.coverUuid}/cover`}
                      alt=""
                      className="size-full object-cover"
                      loading="lazy"
                    />
                    {entry.count > 1 && (
                      <span className="bg-foreground text-background absolute top-1.5 right-1.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-bold">
                        {entry.count}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-sm leading-tight font-semibold">
                    {entry.seriesTitle}
                  </div>
                  <div className="text-muted-foreground mt-0.5 text-xs">
                    {entry.count} {entry.count === 1 ? "issue" : "issues"}
                  </div>
                </V3Link>
              ))}
            </div>
          )}
        </PageContent>
      </PageMain>
    </PageLayout>
  )
}
