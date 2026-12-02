import { useRouter } from "expo-router"
import { Pressable } from "react-native"
import { FlatList } from "react-native-gesture-handler"

import { useComicSeries } from "@/hooks/useComicsServer"
import { comicCountLabel } from "@/lib/comics"

import { ComicCover } from "./ComicCover"
import { SectionHeader } from "./SectionHeader"
import { Stack } from "./ui/Stack"
import { Text } from "./ui/text"

const COVER_WIDTH = 104
const COVER_HEIGHT = Math.floor(COVER_WIDTH * 1.47)

/** A row of comic titles for the home screen, one cover per title. */
export function ComicsShelf() {
  const router = useRouter()
  const { server, accessToken, series } = useComicSeries()
  if (series.length === 0) return null

  return (
    <Stack className="gap-2">
      <SectionHeader title="Comics" href="/comics" />
      <FlatList
        horizontal
        data={series.slice(0, 25)}
        keyExtractor={(entry) => entry.seriesKey}
        contentContainerClassName="gap-3 py-1.5 pr-5"
        showsHorizontalScrollIndicator={false}
        renderItem={({ item: entry }) => (
          <Pressable
            style={{ width: COVER_WIDTH }}
            accessibilityRole="button"
            accessibilityLabel={`${entry.seriesTitle}, ${comicCountLabel(entry.count)}`}
            onPress={() =>
              router.push({
                pathname: "/comic-series/[key]",
                params: { key: entry.seriesKey },
              })
            }
          >
            <ComicCover
              baseUrl={server?.baseUrl}
              accessToken={accessToken}
              comicUuid={entry.coverUuid}
              title={entry.seriesTitle}
              width={COVER_WIDTH}
              height={COVER_HEIGHT}
            />
            <Text className="mt-1.5 text-xs font-semibold" numberOfLines={2}>
              {entry.seriesTitle}
            </Text>
          </Pressable>
        )}
      />
    </Stack>
  )
}
