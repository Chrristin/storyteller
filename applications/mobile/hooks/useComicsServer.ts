import { skipToken } from "@reduxjs/toolkit/query"

import {
  useGetServerAccessTokenQuery,
  useListServersQuery,
} from "@/store/localApi"
import { useListComicSeriesQuery } from "@/store/serverApi"

/**
 * The server comics are read from: the first configured one. Comics are listed
 * only, so there is no per-comic download to tie to a server.
 */
export function useComicsServer() {
  const { data: servers } = useListServersQuery()
  const server = servers?.[0]
  const { data: accessToken } = useGetServerAccessTokenQuery(
    server ? { serverUuid: server.uuid } : skipToken,
  )
  return {
    server,
    accessToken: accessToken ?? null,
  }
}

/** The titles on the server, and whether there are any (for the home menu). */
export function useComicSeries() {
  const { server, accessToken } = useComicsServer()
  const query = useListComicSeriesQuery(
    server ? { serverUuid: server.uuid } : skipToken,
  )
  return {
    server,
    accessToken,
    series: query.data?.series ?? [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    refetch: query.refetch,
  }
}
