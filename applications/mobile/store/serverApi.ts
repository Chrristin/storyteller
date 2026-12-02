import {
  type FetchArgs as BaseFetchArgs,
  createApi,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react"
import * as SecureStore from "expo-secure-store"

import { type BookWithRelations } from "@storyteller-platform/web/src/database/books"
import { type Position } from "@storyteller-platform/web/src/database/positions"
import { type Status } from "@storyteller-platform/web/src/database/statuses"

import { upsertServerBooks } from "@/database/serverBooks"
import { type ComicSeriesDetail, type ComicSeriesEntry } from "@/lib/comics"
import { type ReadiumLocator } from "@/modules/readium/src/Readium.types"
import { type UUID } from "@/uuid"

import { localApi } from "./localApi"

interface FetchArgs extends BaseFetchArgs {
  serverUuid: UUID
}

export interface DriveStatus {
  configured: boolean
  connected: boolean
  accountEmail: string | null
}

export interface DriveBookFile {
  syncedAt: string
  fileName: string
}

export interface DriveSyncResult {
  uuid: UUID
  title: string
  status: "sent" | "replaced" | "skipped" | "failed"
  message?: string
}

export interface DriveSyncResponse {
  sent: number
  replaced: number
  skipped: number
  failed: number
  results: DriveSyncResult[]
}

export interface Delivery {
  drive: DriveStatus
  kindle: {
    smtpConfigured: boolean
    hasAddress: boolean
    defaultAddress: string | null
    available: boolean
  }
}

export interface KindleSentRecord {
  sentAt: string
  address: string | null
}

export interface KindleSendResponse {
  sent: number
  skipped: number
  emails?: number
  /** Per book outcomes. Missing from older servers. */
  results?: {
    uuid: string
    status: "sent" | "skipped" | "failed"
    message?: string
  }[]
}

export const serverApi = createApi({
  reducerPath: "serverApi",
  tagTypes: ["DriveBooks", "KindleSent"],
  async baseQuery(
    args: FetchArgs,
    baseQueryApi,
    extraOptions?: { auth?: boolean },
  ) {
    const serverUuid = args.serverUuid

    const { data: servers = [] } = await baseQueryApi.dispatch(
      localApi.endpoints.listServers.initiate(undefined, { subscribe: false }),
    )

    const server = servers.find((server) => server.uuid === serverUuid)

    if (!server) {
      throw new Error("Failed to make server request, no server configured")
    }

    const makeRequest = fetchBaseQuery({
      baseUrl: new URL("/api/v2", server.baseUrl).toString(),
      async prepareHeaders(headers) {
        if (extraOptions?.auth === false) return

        const accessToken = await SecureStore.getItemAsync(
          `server.${server.uuid}.token`,
        )
        if (!accessToken) return

        headers.set("Authorization", `Bearer ${accessToken}`)

        return headers
      },
      // We use token based auth on mobile. We want to
      // prompt users to log in and produce a mobile app token
      // after upgrading, so we specifically prevent sending
      // cookies, even if there was a valid cookie on
      // device from the v1 auth system
      credentials: "omit",
    })

    return makeRequest(args, baseQueryApi, extraOptions ?? {})
  },
  endpoints: (build) => ({
    listBooks: build.query<BookWithRelations[], { serverUuid: UUID }>({
      // "all" also returns archived books, so the phone keeps their local
      // copies and downloads. Without it an archived book would look deleted.
      query: ({ serverUuid }) => ({
        url: "/books",
        params: { archived: "all" },
        serverUuid,
      }),
    }),
    getBook: build.query<
      BookWithRelations,
      { serverUuid: UUID; bookUuid: UUID }
    >({
      query: ({ bookUuid, serverUuid }) => ({
        url: `/books/${bookUuid}`,
        serverUuid,
      }),
      async onCacheEntryAdded(
        { bookUuid, serverUuid },
        { cacheDataLoaded, dispatch },
      ) {
        const { data: book } = await cacheDataLoaded

        dispatch(
          serverApi.util.updateQueryData(
            "listBooks",
            { serverUuid },
            (draft) => {
              const draftBookIndex = draft.findIndex(
                (book) => book.uuid === bookUuid,
              )
              if (draftBookIndex === -1) {
                draft.push(book)
                return
              }
              draft.splice(draftBookIndex, 1, book)
            },
          ),
        )

        await upsertServerBooks([book], serverUuid)
      },
    }),
    updatePosition: build.mutation<
      null,
      {
        bookUuid: UUID
        serverUuid: UUID
        locator: ReadiumLocator
        timestamp: number
      }
    >({
      query: ({ bookUuid, serverUuid, locator, timestamp }) => ({
        url: `/books/${bookUuid}/positions`,
        serverUuid,
        method: "POST",
        body: {
          locator,
          timestamp,
        },
      }),
    }),
    getPosition: build.query<Position, { bookUuid: UUID; serverUuid: UUID }>({
      query: ({ bookUuid, serverUuid }) => ({
        url: `/books/${bookUuid}/positions`,
        serverUuid,
      }),
    }),
    listStatuses: build.query<Status[], { serverUuid: UUID }>({
      query: ({ serverUuid }) => ({
        url: `/statuses`,
        serverUuid,
      }),
    }),
    updateStatus: build.mutation<
      void,
      { bookUuid: UUID; serverUuid: UUID; statusUuid: UUID | null }
    >({
      query: ({ bookUuid, serverUuid, statusUuid }) => ({
        url: `/books/${bookUuid}/status`,
        serverUuid,
        method: "PUT",
        body: {
          status: statusUuid,
        },
      }),
    }),
    listUserRatings: build.query<
      { bookUuid: UUID; rating: number | null; review: string | null }[],
      { serverUuid: UUID }
    >({
      query: ({ serverUuid }) => ({ url: "/user/ratings", serverUuid }),
    }),
    setBookRating: build.mutation<
      void,
      {
        bookUuid: UUID
        serverUuid: UUID
        body: { rating?: number | null; review?: string | null }
      }
    >({
      query: ({ bookUuid, serverUuid, body }) => ({
        url: `/books/${bookUuid}/rating`,
        serverUuid,
        method: "PUT",
        body,
      }),
    }),
    deleteBookRating: build.mutation<
      void,
      { bookUuid: UUID; serverUuid: UUID }
    >({
      query: ({ bookUuid, serverUuid }) => ({
        url: `/books/${bookUuid}/rating`,
        serverUuid,
        method: "DELETE",
      }),
    }),
    listShelves: build.query<
      {
        uuid: UUID
        name: string
        filter?: unknown
        books: { bookUuid: UUID }[]
      }[],
      { serverUuid: UUID }
    >({
      query: ({ serverUuid }) => ({ url: "/shelves", serverUuid }),
    }),
    createShelf: build.mutation<
      { uuid: UUID },
      { serverUuid: UUID; name: string; books: UUID[] }
    >({
      query: ({ serverUuid, name, books }) => ({
        url: "/shelves",
        serverUuid,
        method: "POST",
        body: { name, books },
      }),
    }),
    setShelfBooks: build.mutation<
      unknown,
      { serverUuid: UUID; shelfUuid: UUID; books: UUID[] }
    >({
      query: ({ serverUuid, shelfUuid, books }) => ({
        url: `/shelves/${shelfUuid}`,
        serverUuid,
        method: "PUT",
        body: { books },
      }),
    }),
    getDriveStatus: build.query<DriveStatus, { serverUuid: UUID }>({
      query: ({ serverUuid }) => ({ url: "/drive", serverUuid }),
    }),
    getDelivery: build.query<Delivery, { serverUuid: UUID }>({
      query: ({ serverUuid }) => ({ url: "/delivery", serverUuid }),
    }),
    sendBooksToKindle: build.mutation<
      KindleSendResponse,
      { serverUuid: UUID; books: UUID[] }
    >({
      query: ({ serverUuid, books }) => ({
        url: "/books/kindle",
        serverUuid,
        method: "POST",
        body: { books },
      }),
      invalidatesTags: ["KindleSent"],
    }),
    listKindleSent: build.query<
      Record<string, KindleSentRecord>,
      { serverUuid: UUID; books: UUID[] }
    >({
      query: ({ serverUuid, books }) => ({
        url: "/books/kindle/sent",
        serverUuid,
        method: "POST",
        body: { books },
      }),
      // An older server answers 404: callers read a missing result as nothing sent.
      providesTags: ["KindleSent"],
    }),
    listDriveBooks: build.query<
      Record<string, DriveBookFile>,
      { serverUuid: UUID; books: UUID[] }
    >({
      query: ({ serverUuid, books }) => ({
        url: "/drive/books",
        serverUuid,
        method: "POST",
        body: { books },
      }),
      providesTags: ["DriveBooks"],
    }),
    /**
     * A plain POST to a server route, used by "Add to collection" for
     * /collections, /collections/books, /series/books, /books/tags and
     * /books/creators. The reply is the created object or empty (204).
     */
    postServerJson: build.mutation<
      unknown,
      { serverUuid: UUID; url: string; body: unknown }
    >({
      query: ({ serverUuid, url, body }) => ({
        url,
        serverUuid,
        method: "POST",
        body,
      }),
    }),
    listComicSeries: build.query<
      { series: ComicSeriesEntry[] },
      { serverUuid: UUID }
    >({
      query: ({ serverUuid }) => ({ url: "/comics", serverUuid }),
    }),
    getComicSeries: build.query<
      ComicSeriesDetail,
      { serverUuid: UUID; seriesKey: string }
    >({
      query: ({ serverUuid, seriesKey }) => ({
        url: `/comics/series/${encodeURIComponent(seriesKey)}`,
        serverUuid,
      }),
    }),
    syncBooksToDrive: build.mutation<
      DriveSyncResponse,
      { serverUuid: UUID; books: UUID[]; overwrite?: boolean }
    >({
      query: ({ serverUuid, books, overwrite }) => ({
        url: "/drive/sync",
        serverUuid,
        method: "POST",
        body: { books, overwrite: overwrite === true },
      }),
      invalidatesTags: ["DriveBooks"],
    }),
  }),
})

export const {
  useListBooksQuery,
  useLazyGetBookQuery,
  useGetDriveStatusQuery,
  useGetDeliveryQuery,
  useSendBooksToKindleMutation,
  useListDriveBooksQuery,
  useListKindleSentQuery,
  useSyncBooksToDriveMutation,
  useListComicSeriesQuery,
  useGetComicSeriesQuery,
} = serverApi

export function getDownloadUrl(
  baseUrl: string,
  bookUuid: string,
  format: "readaloud" | "audiobook" | "ebook",
) {
  const url = new URL(`/api/v2/books/${bookUuid}/files`, baseUrl)
  url.searchParams.append("format", format)
  return url.toString()
}

export const COVER_SIZES = {
  text: { width: 232, height: 352 },
  audio: { width: 232, height: 232 },
} as const

export function getImageUrl(baseUrl: string, sha256: string, size: number) {
  const url = new URL(`/api/v2/images/${sha256}`, baseUrl)
  url.searchParams.append("s", Math.round(size).toString())
  return url.toString()
}

export function getCoverUrl(
  baseUrl: string,
  book: {
    uuid: string
    textCoverSha256: string | null
    audioCoverSha256: string | null
    serverUpdatedAt: string | null
  },
  kind: "text" | "audio",
): string {
  const sha256 = kind === "text" ? book.textCoverSha256 : book.audioCoverSha256

  if (sha256 === null) {
    return getLegacyCoverUrl(baseUrl, book.uuid, {
      width: COVER_SIZES[kind].width,
      height: COVER_SIZES[kind].height,
      audio: kind === "audio",
      serverUpdatedAt: book.serverUpdatedAt,
    })
  }

  return getImageUrl(
    baseUrl,
    sha256,
    Math.max(COVER_SIZES[kind].height, COVER_SIZES[kind].width),
  )
}

export function getLegacyCoverUrl(
  baseUrl: string,
  bookUuid: string,
  {
    height,
    width,
    audio = false,
    serverUpdatedAt,
  }: {
    height?: number
    width?: number
    audio?: boolean
    serverUpdatedAt?: string | null
  } = {},
) {
  const url = new URL(`/api/v2/books/${bookUuid}/cover`, baseUrl)

  if (audio) {
    url.searchParams.append("audio", "true")
  }
  if (height) {
    url.searchParams.append("h", height.toString())
  }
  if (width) {
    url.searchParams.append("w", width.toString())
  }
  if (serverUpdatedAt) {
    url.searchParams.append("v", new Date(serverUpdatedAt).valueOf().toString())
  }
  return url.toString()
}
