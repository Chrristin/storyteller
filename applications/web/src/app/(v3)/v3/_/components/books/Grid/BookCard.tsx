import { Popover } from "@base-ui/react/popover"
import { useFormatter, useLocale } from "next-intl"
import { useQueryState } from "nuqs"
import { Fragment, memo, useCallback, useMemo } from "react"

import { useCommon } from "@storyteller/intl"
import { IconReadaloud } from "@storyteller/web-ui/icons"
import { useIsMobile } from "@storyteller/web-ui/use-mobile"

import { useFormatDuration } from "@v3/_/lib/formatters"
import { cn } from "@v3/_/lib/utils"

import { Cover, isDual } from "@/app/(v3)/v3/_/components/books/Cover"
import { useCoverScope } from "@/app/(v3)/v3/_/components/books/CoverScope"
import {
  MissingBadge,
  hasMissingMedia,
} from "@/app/(v3)/v3/_/components/books/MissingBadge"
import { ProcessingIndicator } from "@/app/(v3)/v3/_/components/books/ProcessingIndicator"
import {
  ProgressDisplayBar,
  getReadingProgress,
} from "@/app/(v3)/v3/_/components/books/ProgressDisplayBar"
import { SelectionCheckbox } from "@/app/(v3)/v3/_/components/books/SelectionCheckbox"
import {
  WaveCover,
  usesWaveCover,
} from "@/app/(v3)/v3/_/components/books/WaveCover"
import { GradePill } from "@/app/(v3)/v3/_/components/books/grade-pill"
import { bookItemDomId } from "@/app/(v3)/v3/_/components/books/keyboard-nav"
import {
  SearchHighlight,
  SearchMatchLine,
  isCreatorDisplayField,
  useSearchMatches,
} from "@/app/(v3)/v3/_/components/books/search-highlight"
import { useUserPreferences } from "@/app/(v3)/v3/_/components/user-preferences-provider"
import { V3Link } from "@/app/(v3)/v3/_/components/v3-link"
import { type BookWithRelations } from "@/database/books"
import { statusDisplayLabel } from "@/database/statusKinds"
import type { GridCardSize } from "@/database/userPreferencesTypes"
import * as icon from "@/icons"
import {
  type CreatorDisplayField,
  type DisplayField,
  type SortContext,
  displaySeriesOf,
  groupDisplayRows,
} from "@/sort"
import { useAppSelector } from "@/store/appState"
import {
  selectShowMissingBadge,
  selectShowProcessingBadge,
  selectShowReadaloudBadge,
} from "@/store/slices/uiSettingsSlice"
import { type UUID } from "@/uuid"

import {
  TITLE_HEIGHT_FOR_CARD_SIZE,
  coverLabel,
  showMetaUnderCard,
} from "./bookCardSizing"

type BookCardProps = {
  book: BookWithRelations
  index?: number
  coverWidth?: number
  muted?: boolean
  selected?: boolean
  keyboardNav?: boolean
  active?: boolean
  isSelecting?: boolean
  isBookSelected?: boolean
  onToggleSelection?: (uuid: UUID) => void
  onSelectRange?: (uuid: UUID, orderedUuids?: UUID[]) => void
  onOpenMenu?: (book: BookWithRelations, anchor: HTMLElement) => void
  onClick?: (
    book: BookWithRelations,
    isSelecting: boolean,
    isBookSelected: boolean,
  ) => void
  displayFields?: DisplayField[]
  displayContext?: SortContext
  gridCardSize: GridCardSize
  handle?: Popover.Handle<unknown>
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let size = bytes / 1024
  let i = 0
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024
    i++
  }
  return `${size.toFixed(1)} ${units[i]}`
}

export function SecondaryText({
  book,
  field,
  ctx,
  compact = false,
  search,
}: {
  book: BookWithRelations
  field: DisplayField
  ctx: SortContext | undefined
  compact?: boolean
  search?: string | null
}): React.ReactNode {
  const { dateTime, relativeTime } = useFormatter()
  const { ratingIcon } = useUserPreferences()
  const locale = useLocale()
  const formatDuration = useFormatDuration()
  const c = useCommon()

  const none = <span className="text-muted-foreground">{"\u2014"}</span>

  switch (field) {
    case "userRating":
      return book.userBookRating?.rating != null ? (
        <span>
          {ratingIcon === "star" ? "★" : "♥"}{" "}
          {book.userBookRating.rating.toFixed(2)}
        </span>
      ) : (
        none
      )
    case "seriesPosition": {
      const series = displaySeriesOf(book, ctx)

      if (!series || series.position == null) return none

      return (
        // TODO: localize
        <span>
          #{series.position} in{" "}
          {search ? (
            <SearchHighlight term={search}>{series.name}</SearchHighlight>
          ) : (
            series.name
          )}
        </span>
      )
    }
    case "publicationDate":
      return book.publicationDate ? (
        <span>{book.publicationDate.slice(0, 4)}</span>
      ) : (
        none
      )
    case "releaseDate":
      return book.releaseDate ? (
        <span>{book.releaseDate.slice(0, 4)}</span>
      ) : (
        none
      )
    case "createdAt":
      return (
        <span>
          {dateTime(new Date(book.createdAt), { dateStyle: "medium" })}
        </span>
      )
    case "updatedAt":
      return (
        <span>
          {relativeTime(new Date(book.updatedAt), {
            now: new Date(),
            style: "narrow",
          })}
        </span>
      )
    case "alignedAt":
      return book.alignedAt ? (
        <span>
          {dateTime(new Date(book.alignedAt), { dateStyle: "medium" })}
        </span>
      ) : (
        none
      )
    case "lastRead":
      return book.position?.updatedAt ? (
        <span>
          {relativeTime(new Date(book.position.updatedAt), {
            now: new Date(),
            style: "narrow",
          })}
        </span>
      ) : (
        none
      )
    case "pageCount": {
      const p = book.ebook?.pageCount ?? book.pageCount
      if (p == null) return none
      return (
        <span>
          {compact
            ? c("units.pagesShort", { count: p })
            : c("units.pages", { count: p })}
        </span>
      )
    }
    case "duration": {
      const d = book.audiobook?.duration ?? book.duration
      return d != null ? (
        <span>
          {formatDuration(d, compact ? { compact: true } : undefined)}
        </span>
      ) : (
        none
      )
    }
    case "fileSize": {
      const f = book.ebook?.fileSize ?? book.audiobook?.fileSize ?? null
      return f != null ? <span>{formatFileSize(f)}</span> : none
    }
    case "language":
      return book.language
        ? new Intl.DisplayNames([locale], {
            type: "language",
            languageDisplay: "dialect",
          }).of(book.language)
        : none
    case "title":
    case "authors":
    case "narrators":
    case "translators":
    case "creators":
      return null
    case "alignmentConfidence":
      return book.alignmentSummary?.confidence != null ? (
        <span>{Math.round(book.alignmentSummary.confidence)}%</span>
      ) : (
        none
      )
    case "alignmentGrade":
      return book.alignmentSummary?.grade ? (
        <GradePill grade={book.alignmentSummary.grade} />
      ) : (
        none
      )
    case "alignmentPreviousGrade":
      return book.alignmentSummary?.previousGrade ? (
        <GradePill
          grade={book.alignmentSummary.previousGrade}
          className="opacity-60"
        />
      ) : (
        none
      )
    case "alignmentSentenceCoverage":
      return book.alignmentSummary?.sentenceCoverage != null ? (
        <span>{Math.round(book.alignmentSummary.sentenceCoverage)}%</span>
      ) : (
        none
      )
    case "alignmentAudioCoverage":
      return book.alignmentSummary?.audioCoverage != null ? (
        <span>{Math.round(book.alignmentSummary.audioCoverage)}%</span>
      ) : (
        none
      )
    case "status":
      return book.status ? <span>{statusDisplayLabel(book.status)}</span> : none
    default: {
      const _exhaustive: never = field
      return null
    }
  }
}

const MAX_CARD_CREATORS = 5

function creatorsFor(
  book: BookWithRelations,
  field: CreatorDisplayField,
): { uuid: string; name: string; role?: string | null }[] {
  switch (field) {
    case "authors":
      return book.authors
    case "narrators":
      return book.narrators
    case "translators":
      return book.creators.filter((c) => c.role === "trl")
    case "creators":
      return book.creators.filter((c) => c.role !== "trl")
  }
}

const CREATOR_LINK_BASE: Record<CreatorDisplayField, string | null> = {
  authors: "/authors",
  narrators: "/narrators",
  translators: "/translators",
  creators: null,
}

export function CreatorsLine({
  book,
  field,
  search,
}: {
  book: BookWithRelations
  field: CreatorDisplayField
  search?: string | null
}) {
  const people = creatorsFor(book, field)
  if (people.length === 0) return null

  const visible = people.slice(0, MAX_CARD_CREATORS)
  const hiddenCount = people.length - visible.length
  const linkBase = CREATOR_LINK_BASE[field]

  return (
    <p className="text-muted-foreground line-clamp-1 text-xs">
      {visible.map((person, index) => {
        const name = search ? (
          <SearchHighlight term={search}>{person.name}</SearchHighlight>
        ) : (
          person.name
        )

        return (
          <Fragment key={person.uuid}>
            {linkBase ? (
              <V3Link
                className="hover:text-tinted-strong relative z-20 hover:underline"
                prefetch={false}
                href={`${linkBase}?item=${person.uuid}`}
                onClick={(e) => {
                  e.stopPropagation()
                }}
              >
                {name}
              </V3Link>
            ) : (
              name
            )}
            {/* the mixed-role row disambiguates each person by their marc code */}
            {field === "creators" && person.role && (
              <span className="text-muted-foreground/60"> ({person.role})</span>
            )}
            {index < visible.length - 1 && ", "}
          </Fragment>
        )
      })}
      {hiddenCount > 0 && ` +${hiddenCount}`}
      {field === "translators" && (
        <span className="text-muted-foreground/60"> (trl)</span>
      )}
    </p>
  )
}

function formatChipLabel(
  ebook: boolean,
  audiobook: boolean,
  readaloud: boolean,
) {
  const parts = [
    ebook ? "Ebook" : null,
    audiobook ? "audiobook" : null,
    readaloud ? "read-aloud" : null,
  ].filter((part): part is string => part !== null)
  if (parts.length <= 1) return parts[0] ?? ""
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

const CHIP_CLASS =
  "flex size-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"

/**
 * Small round chips at the top right of a cover: which formats the book has.
 * Display only, so they never take clicks. Above the cover and the link
 * overlay, below the selection checkbox (top left).
 */
function FormatChips({
  ebook,
  audiobook,
  readaloud,
}: {
  ebook: boolean
  audiobook: boolean
  readaloud: boolean
}) {
  const label = formatChipLabel(ebook, audiobook, readaloud)
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className="pointer-events-none absolute top-2 right-2 z-20 flex gap-1.5"
    >
      {ebook && (
        <span className={CHIP_CLASS}>
          <icon.BookAlt className="size-3.5" />
        </span>
      )}
      {audiobook && (
        <span className={CHIP_CLASS}>
          <icon.Headphones className="size-3.5" />
        </span>
      )}
      {readaloud && (
        <span className={CHIP_CLASS}>
          <IconReadaloud className="size-4" />
        </span>
      )}
    </div>
  )
}

function isCreatorField(field: DisplayField): field is CreatorDisplayField {
  return isCreatorDisplayField(field)
}

export const BookCard = memo(function BookCard({
  book,
  index,
  coverWidth = 180,
  muted = false,
  selected = false,
  keyboardNav = false,
  active = false,
  isSelecting = false,
  isBookSelected = false,
  onToggleSelection,
  onSelectRange,
  onOpenMenu,
  onClick,
  displayFields = ["authors", "title"],
  displayContext,
  gridCardSize,
  handle,
}: BookCardProps) {
  const isMobile = useIsMobile()

  const showReadaloudBadge = useAppSelector(selectShowReadaloudBadge)
  const showProcessingBadge = useAppSelector(selectShowProcessingBadge)
  const showMissingBadge = useAppSelector(selectShowMissingBadge)

  const hasReadaloud = book.readaloud !== null
  const isSynced =
    hasReadaloud && book.readaloud?.status === "ALIGNED" && showReadaloudBadge
  const isProcessing =
    book.readaloud?.status === "PROCESSING" && showProcessingBadge

  const isQueued = book.readaloud?.status === "QUEUED" && showProcessingBadge

  const isMissing = showMissingBadge && hasMissingMedia(book)
  const { gridCoverDisplay, titlesUnderCovers } = useUserPreferences()
  const showMeta = showMetaUnderCard(titlesUnderCovers, displayFields)
  const accessibleName = coverLabel(
    book.title,
    book.authors.map((a) => a.name),
  )
  const hasDualFormat = isDual(book)
  // One cover per book. A book with both formats (or a synced read-aloud)
  // shows just its tall ebook cover, not the pile of two covers; the format
  // chips at the top right say what the book has.
  const fillCover = gridCoverDisplay !== "auto" || hasDualFormat
  const audioImage = book.audiobook?.cover
  const showsAudiobookOnly =
    gridCoverDisplay === "audiobook" ||
    (gridCoverDisplay === "auto" && !hasDualFormat && !book.ebook)
  const waveImage =
    showsAudiobookOnly && audioImage && usesWaveCover(audioImage)
      ? audioImage
      : null

  const displayRows = useMemo(
    () => groupDisplayRows(displayFields),
    [displayFields],
  )
  const progress = getReadingProgress(book)

  const scope = useCoverScope(book)

  const [search] = useQueryState("search")

  const { visibleCategories, overrides } = useSearchMatches(
    book,
    search,
    displayFields,
  )

  const isSmallestCover = gridCardSize === "smallest"
  // The same small lift and tilt an ebook cover has on hover, for covers that
  // are drawn as one fixed tile (joined books, audiobook waves). It listens to
  // the card, because the link overlay sits above the cover.
  const hoverLift = isSelecting
    ? undefined
    : "transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:-rotate-2"
  const hasEbookFormat = book.ebook !== null || book.readaloud !== null
  const hasAudioFormat = book.audiobook !== null

  const cardContent = (
    <>
      <div className="relative flex aspect-2/3 shrink-0 flex-col items-center justify-center transition-shadow">
        <div
          // No coloured panel behind the cover: it only holds the progress bar.
          className={cn(
            "rounded-card absolute inset-0 flex flex-col-reverse overflow-hidden",
          )}
        >
          {progress !== null && progress > 0 && (
            <ProgressDisplayBar
              progress={progress}
              book={book}
              className="relative z-10"
            />
          )}

          {(isProcessing || isQueued) && (
            <ProcessingIndicator
              book={book}
              size={22}
              className="absolute right-1.5 bottom-1.5 z-10"
            />
          )}
        </div>

        {waveImage ? (
          <WaveCover
            book={book}
            image={waveImage}
            width={coverWidth}
            showMeta={!titlesUnderCovers}
            className={cn("rounded-card", hoverLift)}
          />
        ) : (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center",
              // No overflow-hidden here: the tilting element must not be
              // clipped by a box that does not tilt with it. The Tile rounds
              // and clips its own image.
              fillCover
                ? cn("rounded-card", hoverLift)
                : hasDualFormat && "p-2",
            )}
          >
            <Cover
              book={book}
              width={coverWidth}
              interactive={!isSelecting}
              displayMode={gridCoverDisplay}
              fill={fillCover}
              className={fillCover ? "rounded-card" : undefined}
            />
          </div>
        )}

        {!showMeta && !onClick && (
          <V3Link
            href={`/books/${book.uuid}`}
            prefetch={false}
            aria-label={accessibleName}
            title={accessibleName}
            className="rounded-card absolute inset-0 z-10"
          />
        )}

        {onToggleSelection && (
          <SelectionCheckbox
            uuid={book.uuid}
            checked={isBookSelected}
            isSelecting={isSelecting}
            onToggle={onToggleSelection}
            onSelectRange={onSelectRange}
            className={cn("absolute top-1.5 left-1.5 z-30")}
          />
        )}

        {!isSmallestCover && (hasEbookFormat || hasAudioFormat) && (
          <FormatChips
            ebook={hasEbookFormat}
            audiobook={hasAudioFormat}
            readaloud={isSynced && !isMobile}
          />
        )}

        {!isQueued && !isProcessing && isMissing && (
          <MissingBadge
            book={book}
            className="absolute right-1.5 bottom-1.5 z-20 size-5!"
          />
        )}

        {onOpenMenu && handle && (
          <Popover.Trigger
            handle={handle}
            aria-label="Open menu"
            className={cn(
              "absolute bottom-2 z-20",
              waveImage && !titlesUnderCovers ? "right-1.5" : "left-1.5",
              "flex size-4 items-center justify-center rounded-full text-white transition-colors",
              !isMobile &&
                !handle.isOpen &&
                "opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100",
            )}
            onClick={(e) => {
              e.stopPropagation()
              onOpenMenu(book, e.currentTarget)
            }}
          >
            <icon.DotsVertical className="size-3.5" />
          </Popover.Trigger>
        )}
      </div>

      {showMeta && displayRows.length > 0 && (
        <div className="mt-2 flex min-h-0 flex-1 flex-col gap-0.5 px-1">
          {displayRows.map((row) => {
            const [field] = row
            if (!field) return null

            if (field === "title") {
              return (
                <V3Link
                  key="title"
                  href={`/books/${book.uuid}`}
                  prefetch={false}
                  className={cn(!onClick && "big-link")}
                >
                  <h3
                    lang={book.language ?? undefined}
                    className={cn(
                      "group-hover:text-tinted-strong line-clamp-2",
                      "font-heading",
                      "hyphens-auto",
                      "leading-[1.2]",
                      isSmallestCover && "text-sm leading-[1.15]",
                      // otherwise looks wack
                      "[font-variant-ligatures:none]",
                    )}
                    style={{ height: TITLE_HEIGHT_FOR_CARD_SIZE[gridCardSize] }}
                  >
                    {search && visibleCategories.has("title") ? (
                      <SearchHighlight term={search}>
                        {book.title}
                      </SearchHighlight>
                    ) : (
                      book.title
                    )}
                  </h3>
                </V3Link>
              )
            }

            if (isCreatorField(field)) {
              const override = overrides.get(field)

              if (override && search) {
                return (
                  <SearchMatchLine key={field} match={override} term={search} />
                )
              }

              return (
                <CreatorsLine
                  key={field}
                  book={book}
                  field={field}
                  search={search}
                />
              )
            }

            const hasPill =
              row.includes("alignmentGrade") ||
              row.includes("alignmentPreviousGrade")

            return (
              <div
                key={row.join("+")}
                className={cn(
                  "text-muted-foreground text-xs tabular-nums",
                  hasPill
                    ? "flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap"
                    : "line-clamp-1",
                )}
              >
                {row.map((f, i) => (
                  <Fragment key={f}>
                    {i > 0 && (
                      <span className="text-muted-foreground/50">
                        {hasPill ? "·" : " · "}
                      </span>
                    )}
                    <SecondaryText
                      book={book}
                      field={f}
                      ctx={displayContext}
                      compact
                      search={search}
                    />
                  </Fragment>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </>
  )

  const handleCardClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.shiftKey && onSelectRange) {
        e.preventDefault()
        onSelectRange(book.uuid)
        return
      }

      onClick?.(book, isSelecting, isBookSelected)
    },
    [book, onClick, onSelectRange, isSelecting, isBookSelected],
  )

  return (
    <div
      data-book-uuid={book.uuid}
      {...(index !== undefined && { "data-index": index })}
      {...(keyboardNav && {
        id: bookItemDomId(book.uuid),
        role: "option",
        "aria-selected": active,
      })}
      className={cn(
        "group rounded-card relative flex h-full min-h-0 flex-col transition-opacity duration-200 hover:z-10",
        muted && "opacity-50",
        selected &&
          !isBookSelected &&
          "ring-cover-header bg-tint-strong/20 [&_h3]:text-tinted-strong ring-offset-background ring-2 ring-offset-2",
        isBookSelected && "ring-cover-header rounded-lg ring-2",
        active && "rounded-lg ring-2 ring-blue-500 ring-offset-2 outline-none",
      )}
      {...scope}
    >
      <div
        key={book.uuid}
        role={keyboardNav ? undefined : "button"}
        onKeyDown={
          !keyboardNav && onClick
            ? (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  onClick(book, isSelecting, isBookSelected)
                }
              }
            : undefined
        }
        {...(!showMeta &&
          onClick && { "aria-label": accessibleName, title: accessibleName })}
        tabIndex={keyboardNav ? -1 : 0}
        onClick={onClick ? handleCardClick : undefined}
        className={cn(
          "relative flex min-h-0 flex-1 flex-col",
          !keyboardNav &&
            "focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none",
        )}
      >
        {cardContent}
      </div>
    </div>
  )
})
