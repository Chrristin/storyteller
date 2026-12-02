import { useRouter } from "expo-router"
import {
  Pressable,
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
import { useComicSeries } from "@/hooks/useComicsServer"
import { comicCountLabel, comicTitleColumns } from "@/lib/comics"

const SIDE = 20
const GAP = 14

/** Comics on the server, one cover per title with the number of issues. */
export default function ComicsScreen() {
  const router = useRouter()
  const dimensions = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const {
    server,
    accessToken,
    series,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useComicSeries()

  const contentWidth =
    dimensions.width - (SIDE + Math.max(insets.left, insets.right)) * 2
  const columns = comicTitleColumns(contentWidth)
  const cellWidth = Math.floor((contentWidth - GAP * (columns - 1)) / columns)
  const cellHeight = Math.floor(cellWidth * 1.47)

  return (
    <ScreenHeader title="Comics">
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
        {series.length === 0 ? (
          <Text className="text-muted-foreground py-6">
            {isLoading
              ? "Loading comics"
              : isError
                ? "Could not load comics from the server."
                : "No comics on the server yet."}
          </Text>
        ) : (
          <View className="flex-row flex-wrap" style={{ gap: GAP }}>
            {series.map((entry) => (
              <Pressable
                key={entry.seriesKey}
                style={{ width: cellWidth }}
                accessibilityRole="button"
                accessibilityLabel={`${entry.seriesTitle}, ${comicCountLabel(entry.count)}`}
                onPress={() =>
                  router.push({
                    pathname: "/comic-series/[key]",
                    params: { key: entry.seriesKey },
                  })
                }
              >
                <View>
                  <ComicCover
                    baseUrl={server?.baseUrl}
                    accessToken={accessToken}
                    comicUuid={entry.coverUuid}
                    title={entry.seriesTitle}
                    width={cellWidth}
                    height={cellHeight}
                  />
                  {entry.count > 1 && (
                    <View className="bg-foreground absolute top-1.5 right-1.5 h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5">
                      <Text className="text-background text-xs font-bold">
                        {entry.count}
                      </Text>
                    </View>
                  )}
                </View>
                <Text className="mt-2 text-sm font-semibold" numberOfLines={2}>
                  {entry.seriesTitle}
                </Text>
                <Text className="text-muted-foreground mt-0.5 text-xs">
                  {comicCountLabel(entry.count)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <View className="h-40 w-full" />
      </ScrollView>
      <MiniPlayerWidget />
    </ScreenHeader>
  )
}
