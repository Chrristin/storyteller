import Constants from "expo-constants"
import { Link } from "expo-router"
import {
  BookOpenIcon,
  BugIcon,
  ExternalLinkIcon,
  PlusIcon,
} from "lucide-react-native"
import { Fragment } from "react"
import { Linking, Platform, View } from "react-native"
import { ScrollView } from "react-native-gesture-handler"

import { LoadingView } from "@/components/LoadingView"
import { LoginButton } from "@/components/LoginButton"
import { MiniPlayerWidget } from "@/components/MiniPlayerWidget"
import { ReadingSettings } from "@/components/ReadingSettings"
import { ScreenBackButton } from "@/components/ScreenBackButton"
import { ButtonGroup, ButtonGroupButton } from "@/components/ui/ButtonGroup"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { DiscordIcon } from "@/icons/DiscordIcon"
import { useLibraryLook } from "@/lib/libraryLook"
import { usesSystemHeader } from "@/lib/nativeChrome"
import { type TiltLevel } from "@/lib/tilt"
import { requestNotificationPermission } from "@/lib/notificationPermission"
import {
  useDeleteServerMutation,
  useGetGlobalPreferencesQuery,
  useListServersQuery,
  useUpdateGlobalPreferenceMutation,
} from "@/store/localApi"

export default function Settings() {
  const { data: servers } = useListServersQuery()
  const [deleteServer] = useDeleteServerMutation()
  const [updatePreference] = useUpdateGlobalPreferenceMutation()
  const { data: preferences } = useGetGlobalPreferencesQuery()
  const [look, updateLook] = useLibraryLook()

  if (!preferences) return <LoadingView />

  return (
    <View className="px-safe-or-4 flex-1 items-start">
      {/* Contributes header options, it does not render a view. */}
      <ScreenBackButton />
      <ScrollView
        className="w-full pt-2"
        contentInsetAdjustmentBehavior={
          usesSystemHeader ? "automatic" : "never"
        }
      >
        <View className="bg-card border-border mb-4 rounded-xl border p-4">
          <Text variant="h2">Servers</Text>
          <View className="pt-3">
            {servers?.map((server) => {
              const serverUrl = new URL(server.baseUrl)
              const homepageUrl = new URL("/", serverUrl.origin)

              return (
                <Fragment key={server.uuid}>
                  <Text>
                    {server.username ? "Logged in" : "Logging in"} to:
                  </Text>
                  <Link className="mb-2" href={homepageUrl.toString()}>
                    <Text className="text-link">{serverUrl.hostname}</Text>
                  </Link>
                  <View>
                    {server.username ? (
                      <>
                        <Text>Logged in as:</Text>
                        <Text>{server.username}</Text>
                        <Button
                          accessibilityLabel={`Log out of ${serverUrl.hostname}`}
                          variant="secondary"
                          className="my-2"
                          size="flex"
                          onPress={() => {
                            deleteServer({ uuid: server.uuid })
                          }}
                        >
                          <Text>Log out</Text>
                        </Button>
                      </>
                    ) : (
                      <LoginButton
                        serverUrl={homepageUrl.toString()}
                        serverUuid={server.uuid}
                      />
                    )}
                  </View>
                </Fragment>
              )
            })}
          </View>
          <Link href="/server" asChild>
            <Button
              accessibilityLabel="Add server"
              variant="ghost"
              size="flex"
              onPress={() => {}}
            >
              <Icon as={PlusIcon} />
              <Text>Add server</Text>
            </Button>
          </Link>
        </View>
        <View className="bg-card border-border mb-4 rounded-xl border p-4">
          <Text variant="h2">Automatic Rewind</Text>
          <Text variant="p" className="text-muted-foreground text-sm">
            Storyteller can automatically rewind a few seconds after long breaks
            (a pause greater than five minutes) or audio interruptions (phone
            calls, voice assistants, navigation, etc.).
          </Text>
          <View className="my-3 w-full flex-row items-center gap-10">
            <Text maxFontSizeMultiplier={1} className="text-base">
              Enabled
            </Text>
            <Switch
              accessibilityLabel="Automatic rewind enabled"
              checked={preferences.automaticRewind.enabled}
              onCheckedChange={(value) =>
                updatePreference({
                  name: "automaticRewind",
                  value: {
                    ...preferences.automaticRewind,
                    enabled: value,
                  },
                })
              }
            />
          </View>
          <View className="my-3 w-full gap-2">
            <View className="w-full flex-row items-center justify-between gap-4">
              <Text maxFontSizeMultiplier={1} className="text-base">
                Long break
              </Text>
              <Text maxFontSizeMultiplier={1} className="shrink-0 text-sm">
                {preferences.automaticRewind.afterBreak}s
              </Text>
            </View>
            <Slider
              accessibilityLabel="Automatic rewind after long break"
              disabled={!preferences.automaticRewind.enabled}
              className="w-full"
              start={1}
              stop={30}
              step={1}
              value={preferences.automaticRewind.afterBreak}
              onValueChange={(value) => {
                updatePreference({
                  name: "automaticRewind",
                  value: {
                    ...preferences.automaticRewind,
                    // Rounding to hundredths to account for floating point errors
                    afterBreak: Math.round(value * 100) / 100,
                  },
                })
              }}
            />
          </View>
          <View className="my-3 w-full gap-2">
            <View className="w-full flex-row items-center justify-between gap-4">
              <Text maxFontSizeMultiplier={1} className="text-base">
                Interruption
              </Text>
              <Text maxFontSizeMultiplier={1} className="shrink-0 text-sm">
                {preferences.automaticRewind.afterInterruption}s
              </Text>
            </View>
            <Slider
              accessibilityLabel="Automatic rewind after interruption"
              disabled={!preferences.automaticRewind.enabled}
              className="w-full"
              start={1}
              stop={30}
              step={1}
              value={preferences.automaticRewind.afterInterruption}
              onValueChange={(value) => {
                updatePreference({
                  name: "automaticRewind",
                  value: {
                    ...preferences.automaticRewind,
                    // Rounding to hundredths to account for floating point errors
                    afterInterruption: Math.round(value * 100) / 100,
                  },
                })
              }}
            />
          </View>
        </View>
        <ReadingSettings />
        {Platform.OS === "android" && (
          <View className="mt-8">
            <Text variant="h2">Downloads</Text>
            <Text variant="p" className="text-sm">
              Storyteller can show a notification with download progress, so you
              can follow downloads while the app is in the background.
            </Text>
            <View className="my-3 w-full flex-row items-center gap-10">
              <Text maxFontSizeMultiplier={1} className="text-lg">
                Show download notification
              </Text>
              <Switch
                checked={preferences.downloadNotifications === true}
                onCheckedChange={async (value) => {
                  if (!value) {
                    updatePreference({
                      name: "downloadNotifications",
                      value: false,
                    })
                    return
                  }

                  const result = await requestNotificationPermission()
                  if (result === "blocked") {
                    await Linking.openSettings()
                  }
                  updatePreference({
                    name: "downloadNotifications",
                    value: result === "granted",
                  })
                }}
              />
            </View>
          </View>
        )}
        <View className="bg-card border-border mb-4 gap-3 rounded-xl border p-4">
          <Text variant="h2">Library look</Text>
          <View className="gap-2">
            <Text maxFontSizeMultiplier={1} className="text-base">
              Cover tilt
            </Text>
            <ButtonGroup<TiltLevel>
              value={look.tilt}
              onChange={(tilt) => updateLook({ tilt })}
            >
              <ButtonGroupButton
                accessibilityLabel="Cover tilt off"
                value="off"
              >
                <Text>Off</Text>
              </ButtonGroupButton>
              <ButtonGroupButton
                accessibilityLabel="Cover tilt subtle"
                value="subtle"
              >
                <Text>Subtle</Text>
              </ButtonGroupButton>
              <ButtonGroupButton
                accessibilityLabel="Cover tilt medium"
                value="medium"
              >
                <Text>Medium</Text>
              </ButtonGroupButton>
              <ButtonGroupButton
                accessibilityLabel="Cover tilt strong"
                value="strong"
              >
                <Text>Strong</Text>
              </ButtonGroupButton>
            </ButtonGroup>
          </View>
          <View className="w-full flex-row items-center justify-between gap-4">
            <Text maxFontSizeMultiplier={1} className="flex-1 text-base">
              Titles under covers
            </Text>
            <Switch
              accessibilityLabel="Show titles under covers"
              checked={look.showTitles}
              onCheckedChange={(showTitles) => updateLook({ showTitles })}
            />
          </View>
          <View className="w-full flex-row items-center justify-between gap-4">
            <Text maxFontSizeMultiplier={1} className="flex-1 text-base">
              Wave fill behind audiobook covers
            </Text>
            <Switch
              accessibilityLabel="Wave fill behind audiobook covers"
              checked={look.waveFill}
              onCheckedChange={(waveFill) => updateLook({ waveFill })}
            />
          </View>
          <View className="w-full flex-row items-center justify-between gap-4">
            <Text maxFontSizeMultiplier={1} className="flex-1 text-base">
              Currently reading strip
            </Text>
            <Switch
              accessibilityLabel="Show the currently reading strip"
              checked={look.showCurrentlyReading}
              onCheckedChange={(showCurrentlyReading) =>
                updateLook({ showCurrentlyReading })
              }
            />
          </View>
        </View>
        <View className="bg-card border-border mb-4 gap-3 rounded-xl border p-4">
          <Text variant="h2">Logging</Text>
          <Button
            accessibilityLabel={
              preferences.logLevel === "debug"
                ? "Disable debug logging"
                : "Enable debug logging"
            }
            variant="secondary"
            size="flex"
            onPress={() => {
              updatePreference({
                name: "logLevel",
                value:
                  preferences.logLevel === "debug"
                    ? __DEV__
                      ? "info"
                      : "error"
                    : "debug",
              })
            }}
          >
            <Text>
              {preferences.logLevel === "debug" ? "Disable" : "Enable"} debug
              logging
            </Text>
          </Button>
          <Link href="/log" asChild>
            <Button accessibilityLabel="View logs" size="flex" variant="ghost">
              <Text>View logs</Text>
            </Button>
          </Link>
        </View>
        <View className="bg-card border-border mb-4 rounded-xl border p-4">
          <Text variant="h2">About</Text>

          <Text variant="p" className="text-muted-foreground mt-2 text-sm">
            Version {Constants.expoConfig?.version}
          </Text>

          <View className="mt-4 gap-3">
            <View className="flex-row items-center justify-start gap-2">
              <Icon
                as={BookOpenIcon}
                size={20}
                className="text-foreground/50"
              />
              <Link
                href="https://storyteller-platform.dev/"
                className="ml-1 text-base"
              >
                <Text>Documentation</Text>
              </Link>
              <Icon
                as={ExternalLinkIcon}
                size={14}
                className="text-muted-foreground"
              />
            </View>

            <View className="flex-row items-center justify-start gap-2">
              <Icon as={BugIcon} size={20} className="text-muted-foreground" />
              <Link
                href="https://gitlab.com/storyteller-platform/storyteller/-/issues/new?type=ISSUE"
                className="ml-1 text-base"
              >
                <Text>Report an issue</Text>
              </Link>
              <Icon
                as={ExternalLinkIcon}
                size={14}
                className="text-muted-foreground"
              />
            </View>

            <View className="flex-row items-center justify-start gap-2">
              <DiscordIcon size={20} />
              <Link href="https://discord.gg/KhSvFqcrza" className="text-base">
                <Text>Join us on Discord</Text>
              </Link>
              <Icon
                as={ExternalLinkIcon}
                size={14}
                className="text-muted-foreground"
              />
            </View>
          </View>
        </View>

        <View className="h-40 w-full" />
      </ScrollView>
      <MiniPlayerWidget />
    </View>
  )
}
