"use client"

import { V3Link } from "@v3/_/components/v3-link"

import { useListComicSeriesQuery } from "@/store/api"

const ROW_LIMIT = 25

/** A row of comic titles for the home page, one cover per title. */
export function ComicsRow() {
  const { data } = useListComicSeriesQuery()
  const series = (data?.series ?? []).slice(0, ROW_LIMIT)
  if (series.length === 0) return null

  return (
    <div className="group/shelf flex flex-col gap-2 px-2">
      <div className="flex items-baseline gap-3 px-4">
        <h2 className="font-heading text-lg font-medium">Comics</h2>
        <V3Link
          href="/comics"
          className="text-muted-foreground hover:text-foreground text-sm opacity-100 transition-colors transition-opacity md:opacity-0 md:group-hover/shelf:opacity-100"
        >
          See all
        </V3Link>
      </div>
      <div className="scroll-x flex snap-x scroll-pl-4 gap-4 px-4 pb-2">
        {series.map((entry) => (
          <V3Link
            key={entry.seriesKey}
            href={`/comics/${encodeURIComponent(entry.seriesKey)}`}
            className="group block w-[150px] shrink-0 snap-start"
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
          </V3Link>
        ))}
      </div>
    </div>
  )
}
