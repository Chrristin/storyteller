"use client"

import {
  PageContent,
  PageHeader,
  PageLayout,
  PageMain,
} from "@storyteller/web-ui/page-layout"
import { Spinner } from "@storyteller/web-ui/spinner"

import { SiteHeader } from "@v3/_/components/site-header"

import { useGetComicSeriesQuery } from "@/store/api"

/**
 * The number printed large across a cover's bottom-left corner, half on the
 * cover and half below it. Longer numbers ("V12", "125") are set smaller.
 */
function numberSizeRem(label: string): number {
  return label.length > 3 ? 2 : 3
}

export function ComicSeriesPage({ seriesKey }: { seriesKey: string }) {
  const { data, isLoading, isError } = useGetComicSeriesQuery(seriesKey)

  return (
    <PageLayout>
      <PageMain>
        <PageHeader>
          <SiteHeader
            breadcrumbs={[
              { label: "Comics", url: "/comics" },
              { label: data?.seriesTitle ?? "Comics" },
            ]}
          />
        </PageHeader>
        <PageContent className="p-4">
          {isLoading ? (
            <Spinner />
          ) : isError || !data ? (
            <p className="text-muted-foreground">
              Could not load this title from the server.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-x-5 gap-y-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
              {data.comics.map((comic) => (
                <div key={comic.uuid} className="pb-9" title={comic.title}>
                  <div className="bg-muted relative aspect-[2/3] rounded-md shadow-md">
                    {comic.hasCover ? (
                      <img
                        src={`/api/v2/comics/${comic.uuid}/cover`}
                        alt=""
                        className="size-full rounded-md object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex size-full items-end p-2 text-xs font-semibold">
                        {comic.title}
                      </div>
                    )}
                    {comic.label !== "" && (
                      <span
                        className="text-foreground absolute -bottom-[0.55em] -left-1 leading-none font-extrabold tracking-tight"
                        style={{
                          fontSize: `${numberSizeRem(comic.label)}rem`,
                          textShadow:
                            "0 1px 3px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)",
                        }}
                      >
                        {comic.label}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </PageContent>
      </PageMain>
    </PageLayout>
  )
}
