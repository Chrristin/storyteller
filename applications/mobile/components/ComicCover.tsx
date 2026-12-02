import { Image } from "expo-image"
import { View } from "react-native"

import { Text } from "@/components/ui/text"
import { comicCoverUrl } from "@/lib/comics"

/** A comic cover, or a plain card with the title when it has none. */
export function ComicCover({
  baseUrl,
  accessToken,
  comicUuid,
  title,
  width,
  height,
  hasCover = true,
}: {
  baseUrl: string | undefined
  accessToken: string | null
  comicUuid: string
  title: string
  width: number
  height: number
  hasCover?: boolean
}) {
  return (
    <View
      style={{ width, height }}
      className="bg-muted overflow-hidden rounded-md"
    >
      {hasCover && baseUrl ? (
        <Image
          style={{ width: "100%", height: "100%" }}
          alt=""
          aria-hidden
          contentFit="cover"
          source={
            accessToken
              ? {
                  uri: comicCoverUrl(baseUrl, comicUuid),
                  headers: { Authorization: `Bearer ${accessToken}` },
                }
              : { uri: comicCoverUrl(baseUrl, comicUuid) }
          }
        />
      ) : (
        <View className="flex-1 justify-end p-2">
          <Text className="text-xs font-semibold" numberOfLines={4}>
            {title}
          </Text>
        </View>
      )}
    </View>
  )
}
