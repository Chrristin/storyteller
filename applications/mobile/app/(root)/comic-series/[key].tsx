import { skipToken } from "@reduxjs/toolkit/query"
import { useLocalSearchParams } from "expo-router"
import {
  RefreshControl,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { ComicCover } from "@/components/ComicCover"
import { MiniPlayerWidget } from "@/components/MiniPlayerWidget"
import { ScreenHeader } from "@/components/ScreenHeader"
import { Text } from "@/components/ui/text"
import { useComicsServer } from "@/hooks/useComicsServer"
import { comicIssueColumns, comicNumberSize } from "@/lib/comics"
import { useGetComicSeriesQuery } from "@/store/serverApi"

const SIDE = 20
const GAP = 18

/**
 * The comics of one title as a grid of covers. The number (V2, 19) is printed
 * large across each cover's bottom-left corner, half on the cover and half
 * below it.
 */
export default function ComicSeriesScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const dimensions = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const { server, accessToken } = useComicsServer()
  const { data, isLoading, isFetching, isError, refetch } =
    useGetComicSeriesQuery(
      server && key ? { serverUuid: server.uuid, seriesKey: key } : skipToken,
    )

  const contentWidth =
    dimensions.width - (SIDE + Math.max(insets.left, insets.right)) * 2
  const columns = comicIssueColumns(contentWidth)
  const cellWidth = Math.floor((contentWidth - GAP * (columns - 1)) / columns)
  const cellHeight = Math.floor(cellWidth * 1.48)

  return (
    <ScreenHeader title={data?.seriesTitle ?? "Comics"}>
      <ScrollView
        className="w-full flex-1"
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={() => {
              void refetch()
            }}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: SIDE + Math.max(insets.left, insets.right),
        }}
      >
        {!data ? (
          <Text className="text-muted-foreground py-6">
            {isLoading
              ? "Loading comics"
              : isError
                ? "Could not load this title from the server."
                : ""}
          </Text>
        ) : (
          <View className="flex-row flex-wrap" style={{ columnGap: GAP }}>
            {data.comics.map((comic) => {
              const numberSize = comicNumberSize(comic.label, cellWidth)
              return (
                <View
                  key={comic.uuid}
                  style={{
                    width: cellWidth,
                    height: cellHeight,
                    marginBottom: Math.ceil(numberSize / 2) + 14,
                  }}
                  accessible
                  accessibilityLabel={comic.title}
                >
                  <ComicCover
                    baseUrl={server?.baseUrl}
                    accessToken={accessToken}
                    comicUuid={comic.uuid}
                    title={comic.title}
                    width={cellWidth}
                    height={cellHeight}
                    hasCover={comic.hasCover}
                  />
                  {comic.label !== "" && (
                    <Text
                      className="text-foreground absolute font-extrabold"
                      numberOfLines={1}
                      style={{
                        left: -3,
                        bottom: -Math.floor(numberSize / 2),
                        fontSize: numberSize,
                        lineHeight: numberSize,
                        letterSpacing: -0.5,
                        textShadowColor: "rgba(0,0,0,0.9)",
                        textShadowRadius: 3,
                        textShadowOffset: { width: 0, height: 1 },
                      }}
                    >
                      {comic.label}
                    </Text>
                  )}
                </View>
              )
            })}
          </View>
        )}
        <View className="h-40 w-full" />
      </ScrollView>
      <MiniPlayerWidget />
    </ScreenHeader>
  )
}
