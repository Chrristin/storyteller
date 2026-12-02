# Fork notes: design system and EAS build

## How theming works

- **Tokens** live in `global.css`. Tailwind v4 `@theme` declares the defaults
  (light); `@layer theme` re-declares them under Uniwind's `@variant light` and
  `@variant dark`. The app follows the system setting (`userInterfaceStyle:
"automatic"` in `app.config.ts`).
- **Class names** use the shadcn-style semantic tokens: `bg-background`,
  `bg-card`, `bg-secondary`, `bg-muted`, `text-foreground`,
  `text-muted-foreground`, `bg-primary` / `text-primary-foreground`,
  `border-border`, `text-destructive`. Change a colour once in `global.css` and
  every screen follows.
- **Components** in `components/ui` (button, text, input, select, dialogs,
  menus) wrap React Native primitives with `class-variance-authority` variants.
  `Text` has the type variants (`h1`–`h4`, `muted`, `small`, ...).
- **Reader colours are separate.** Reading themes, highlight colours and
  custom themes are handled by `useColorTheme`, `colors.ts` and
  `components/ui/tokens/colors.ts`. They are reader content, not app chrome,
  and were left alone.
- `design.ts` and `colors.ts` only hold a few constants (`appColor`,
  highlight tints).

## Screens (`app/(root)`)

| Screen                                                | File                                                                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Library / shelves (home)                              | `index.tsx`, `components/Shelf.tsx`                                                                                                     |
| Full shelf, collection, series, author, narrator, tag | `shelf/[type]`, `collection/[uuid]`, ... all use `components/BookGrid.tsx`                                                              |
| Search                                                | `search.tsx`                                                                                                                            |
| Book detail                                           | `book/[uuid].tsx`                                                                                                                       |
| Reader                                                | `read/[uuid].tsx`, `components/Epub.tsx`, `Toolbar.tsx`, `SelectionMenu.tsx`                                                            |
| Player                                                | `listen/[uuid].tsx`, `components/MiniPlayerWidget.tsx`, `PlayPause.tsx`, `ProgressBar.tsx`                                              |
| Reader sheets                                         | `reading-settings`, `navigation-menu/*`, `speed-menu`, `footnote`, `custom-theme/*`, `custom-fonts`                                     |
| Settings                                              | `settings.tsx`, `components/ReadingSettings.tsx`                                                                                        |
| Login / server                                        | `server.tsx` (add server), `components/LoginButton.tsx` (browser login through the server)                                              |
| Series list                                           | `series-list.tsx` (Library menu, Series): your series as swipeable piles                                                                |
| Archive                                               | `archive.tsx` (Library menu, Archive): books moved to the backroom                                                                      |
| Comics                                                | `comics.tsx` and `comic-series/[key].tsx` (Library menu, Comics): comics on the server, listed only                                     |
| Author collections                                    | `author-collections.tsx` (all authors with two or more books), `author-collection/[author].tsx`                                         |
| Read or listen sheet                                  | `read-or-listen.tsx`: form sheet that asks Read, Read along or Listen when opening a book from a pile                                   |
| Add to collection                                     | `add-to-collection.tsx`: form sheet around `components/AddToCollectionSheet.tsx`                                                        |
| Log                                                   | `log.tsx`: today's log file with Clear and Share, opened from Settings (`/log`)                                                         |
| Media widget click                                    | `notification.click.tsx`: sends `storyteller:///notification.click` from the Android media widget to the playing book's `listen/[uuid]` |

There is no in-app username/password form. Login opens the server's
`/api/v2/token/app` page in a browser and returns to the app through the
`storyteller://settings` deep link, so that scheme must not change.

## The flat design system

- Neutral zinc palette plus one accent (indigo `#4f46e5` light, `#8b8ff8`
  dark). To change the accent, edit `--color-primary`, `--color-link`,
  `--color-accent` and `--color-accent-foreground` in both modes.
- No shadows (`--shadow-*` are zeroed; shadow classes removed from components).
  Separation comes from 1px borders and tonal surfaces (`card`, `secondary`).
- Radii: 6 / 10 / 14 / 20 px (`rounded-sm/md/lg/xl`). Buttons and inputs use
  `lg`, cards `xl`, icon buttons are round.
- Type: system sans for everything in the app chrome (the serif headings are
  gone). Headings are `h1` 30 bold, `h2` 20, `h3` 18, `h4` 16, body 16, meta 14 / 12.
- Not changed: the reader's own fonts and themes.

## Library layout and tilt

- **Covers only.** Grids and shelves show covers without text. A cover is
  always in the same tall 2:3 slot, so rows line up. Ebooks have no mark. An
  audiobook keeps its square cover whole at the top of the slot, and the
  bottom third is filled with four smooth layered waves in the cover's main
  colour (light to dark, on a darker card background). The waves are random
  per book but stable, seeded from the book uuid (`lib/waves.ts`). The main
  colour is the first of the server's cover `colors`, or the average colour of
  its blurhash, saved in the `audioCoverColor` and `textCoverColor` columns
  (migration `1793100000000_add_book_cover_colors`); a book without one gets a
  muted colour derived from its uuid. A small dark
  pill in the top-left corner shows headphones for an audiobook, or headphones
  and a book for a read-aloud. A 3px accent line along the bottom edge shows
  progress. With waves on and Titles under covers off, an audiobook cover also
  writes its author and title in white inside the waves on a soft dark fade
  (not in the currently reading strip or the book page hero); with Titles under
  covers on the text goes back under the cover and the waves stay plain
  (`lib/coverTitleOverlay.ts`). Code: `components/BookCover.tsx`, `components/FormatBadge.tsx`.
- **Tilt.** Each cover leans a little, worked out from the book id so a book
  always leans the same way (`lib/tilt.ts`, a pure function with a test). Only
  the cover tilts, never text, buttons, progress rings or the selection check.
  A book that is selected for Drive or Kindle straightens. The big cover on the
  book page leans a fixed amount to the left.
- **Currently reading strip.** `components/CurrentlyReading.tsx` is the top of
  Home. The book read last is a compact card with a play button (opens and
  plays). Below it, the other books in progress are small round covers (40px,
  overlapping, thin accent ring) with "Now Reading" and a chevron on the right;
  there is no "N more" text. The row is hidden when no other book is in
  progress. Tapping the circles or "Now Reading" opens the **Now Reading
  page**. That page is the existing shelf screen `shelf/currently-reading`
  (reused, not new), now titled "Now Reading": every book with status
  Reading, most recently read first, in the normal book grid. Ordering rules
  are in `lib/nowReading.ts` (with tests).
- **Home sections.** Order: currently reading card, To Read (6), your
  collections, Authors, Recently Added (9), Recently Completed (6). Each title
  row shows the title on the left and "All" (accent colour, 14px semibold,
  label `All: <title>`) on the right of the same line
  (`components/SectionHeader.tsx`), always shown when the section is shown. The
  big outlined button under the grids is gone.
- **Settings, "Library look".** Four controls, saved on the phone (AsyncStorage,
  `lib/libraryLook.ts`, defaults in `lib/libraryLookDefaults.ts`) and applied
  at once through `useLibraryLook()`:
  - Cover tilt: Off, Subtle (1.6 degrees, 1.5px), Medium (3, 2.5px) or
    Strong (5, 4px). Default Subtle.
  - Titles under covers: off by default.
  - Wave fill behind audiobook covers: on by default. Off gives a plain card
    background below the square. An old saved `blurFill` value still counts.
  - Currently reading strip: on by default.
- The only database change is the two nullable cover colour columns above, filled during sync.

## Cloud Android build

The fork reads its Expo account from environment variables, so nothing in the
repo points at the upstream account.

```bash
cd applications/mobile
npx eas-cli login
npx eas-cli init            # creates the project; prints the project id
```

Then give the build your values as EAS environment variables (they are not in
`eas.json`, so nothing needs editing in the repo):

```bash
npx eas-cli env:create --name EXPO_OWNER --value <your-expo-username> --environment development --visibility plaintext
npx eas-cli env:create --name EAS_PROJECT_ID --value <project-id-from-eas-init> --environment development --visibility plaintext
```

Build the development client (installs as `com.christingeorge.storyteller.dev`):

```bash
npx eas-cli build --platform android --profile development
```

Override the package id with `ANDROID_PACKAGE` if you want a different one.
Sentry is only used by the `*-sentry` profiles and needs `SENTRY_AUTH_TOKEN`;
the development profile does not need it.

## Server: automatic ebook and audiobook linking

`applications/web/src/bookLinker.ts` finds an ebook and an audiobook that were
imported as two separate books and merges them into one book with both
formats. It runs every night at 03:30 server time.

- It links only on a shared ISBN/ASIN, or on a near-identical title plus a
  matching author, and only when the pair is each other's clear best match.
  Numbers in titles and series positions must agree. Anything unclear is left
  alone.
- Reading status, rating, shelf entries and progress of the merged-away book
  are kept.
- A track number on only one title ("03 Dragon Reborn" vs "The Dragon Reborn")
  and a leading The/A/An are ignored when pairing ebooks and audiobooks.
- `STORYTELLER_AUTO_LINK=false` turns it off. `STORYTELLER_AUTO_LINK_CRON`
  changes the schedule.
- To run it now, use Settings, Maintenance, "Join ebooks and audiobooks":
  Preview lists what would be joined (and the unclear matches), then
  "Join N books" runs it after a confirm. It uses the probable level, so it
  also joins same-title matches without a matching author. Needs book-create
  permission. The API is the same as before: `GET /api/v2/books/auto-link?level=probable`
  is the dry run, `POST /api/v2/books/auto-link?level=probable` joins.
- Settings, Maintenance, "Draw covers for books without one" calls
  `POST /api/v2/books/covers/generate-missing` (needs book-update permission).

## Rating and favourites sync

No server change was needed.

- **Rating** uses the server's per-user rating API (`PUT/DELETE /books/{id}/rating`, `GET /user/ratings`). It is the same rating the web app shows.
- **Favourites** are the books on a shelf named "Favourites" that the app creates on first use (`/shelves`). It also appears as a shelf in the web app. If you already have a shelf called "Favourites" with no filter, the app uses it.
- A change is saved on the phone first and sent straight away. If the server cannot be reached it is marked as waiting and sent the next time the home screen opens. Otherwise the server's values win.
- Books that exist only on the phone (imported files) keep their rating and favourite locally.

## Sync to Google Drive (for a Kobo)

The server copies the plain ebook of selected books into a `Storyteller` folder
inside the `Rakuten Kobo` folder in the user's own Google Drive, which the Kobo's
own Drive sync reads. It is per user: the server owner saves one Google client in
the web settings (Settings, Server, Google Drive), and each user connects their
own Google account in their web Preferences (Devices tab). The app only asks the
server to do it.

- **What shows is per user.** The app asks the server (`GET /delivery`) what the
  signed-in user can do. Drive buttons appear only for users who connected Google;
  "Send to Kindle" appears only for users who saved a Kindle address when the
  server can send email. A user with neither sees neither.
- **Book page:** a "Google Drive" card and a "Send to Kindle" card, each shown
  only when it applies and the book has an ebook.
- **Library:** long press a book to start selecting, then "Sync N to Drive" and/or
  "Send N to Kindle". When either applies, long press on those tiles starts
  selection instead of the Open book / Play audiobook menu.
- Drive: books already in the folder are skipped unless "Replace files already in
  Drive" is ticked. Only the ebook is sent, never an audiobook or read-aloud
  version. Kindle: groups of up to 25 books, one email per group, and the server
  refuses a group over about 25 MB.

## Signing the Android app

The APK is built on GitHub (`.github/workflows/android-apk.yml`) and signed with
your own key, then published as a Release named `storyteller-<run number>`.

- The key (a keystore with the alias `storyteller`) is made and kept by you, on
  your NAS. It is never committed.
- Two repository secrets give the build the key: `STORYTELLER_KEYSTORE_B64`
  (the keystore file, base64 encoded) and `STORYTELLER_KEYSTORE_PASS` (the
  password, used for both the keystore and the key).
- Android only installs an update over an app signed with the same key. If the
  keystore or its password is lost, the app has to be uninstalled and its
  downloaded books are lost. Keep a copy somewhere other than the NAS.
- Without the two secrets the workflow still builds, signed with Expo's public
  debug key, and attaches the APK to the run instead of publishing a Release.

## Reading themes

Besides Day, Sepia, Crisp White and Night, the app adds six reading themes for
long reading, for new installs and, through a migration, existing ones: Dark Grey,
Soft Grey, Warm Dark, OLED Black, Paper and Soft Sepia. A theme with the same
name that you already have is left as it is. Pure white on pure black is the
maximum contrast (21:1); these sit at about 10:1 to 13:1, which most people find
easier on the eyes for long reading.

## Swipeable piles

Author and series piles (Home Authors, the Authors and Series screens, the series
strip on an author page) are `components/SwipePile.tsx`: one front cover (a plain
`BookCover` without title text, badge or progress line), the edges of the next
two books peeking out behind it as plain rounded rectangles in their cover
colours, a count badge bottom right, and position dots under the cover. Three
tiles per row, with the same width maths as the Home book grids
(`pileTileWidth` in `components/bookGridLayout.ts`). Home shows 6 authors.

- **Order.** Authors: newest added first. Series: series position (unpositioned
  last), then title. The pile carries every book (`Pile.books`,
  `AuthorCollection.books`) and is capped at 30 (`PILE_BOOK_CAP`), so only the
  first 30 can be swiped to; the badge and count line show the real total.
- **Swipe.** A horizontal pan on the tile (active after 10 px sideways, fails
  after 10 px vertical so the ScrollView still scrolls). A short flick (an
  eighth of the tile width, or a fling over 400 px/s that moved at least 6 px)
  shuffles the pile like cards: the front book slides out a little, then goes
  under the pile while the next book (flick left) or the previous (flick right)
  comes on top with a small pop. The front cover only follows the finger a short
  way, it cannot be dragged across the tile. The covers behind the front one are
  the real covers of the next two books at full colour. Light haptic on each
  change. A tap never fires after a swipe.
- **Tap.** A tap anywhere on the pile (cover, name or count) opens the pile, that
  is the author collection or the series. A long press on the front cover opens
  that one book directly (see below).
- **Read or listen.** Opening a book from a pile (long press on the cover) that has both an audio format
  (audiobook or read-aloud) and an ebook downloaded, with no remembered choice,
  shows a small sheet (`app/(root)/read-or-listen.tsx`) with Read, Read along
  (only if the read-aloud is downloaded), Listen and Cancel. The pick is
  remembered per book (`lastFormat`) and used next time without asking. Long
  press the front cover to see the sheet again and change it. One format: opens
  directly. Nothing downloaded: the book page. Grids and lists are unchanged.
  Logic with tests: `lib/pileOpen.ts`.
- **Dots.** Up to 5 books: one dot each. More: always 5 dots, each a fifth of the
  books, and the active (wider, accent) dot is the bucket the current book is in.
- **Screen readers.** The tile is a button labelled "<name>, N books, book i of
  n" with actions Open book, Open <name>, Next book / Previous book (increment/decrement).
- Logic with tests: `lib/swipePile.ts`.

## Series and missing books

The Library menu (the three dots) has a "Series" item (`app/(root)/series-list.tsx`,
route `/series-list`). It shows your series as swipeable piles (see below) with the
name, the number of books and, when there are gaps, "M missing" in amber. Tap a
pile to open the series page. If the same series name comes from two servers it is one pile. The old
Piles screen, its Authors tab and the Missing books list are gone: authors are
covered by the automatic Author collections on Home.

The phone finds missing books itself from the series positions the app already
stores, so it works offline without asking the server. The web app finds gaps on
the server instead (`GET /api/v2/series/gaps`, `src/seriesGaps.ts`, read with
`useGetSeriesGapsQuery`), so the two are separate implementations. On the phone only whole numbers
from 1 up count, and a series needs two different owned positions. The gaps are
the numbers between the lowest and highest owned book, so a series is never
guessed past its last owned book. The series page shows a dashed amber
"#3 Missing" tile in the right place. The logic is in `lib/seriesGaps.ts`,
`lib/piles.ts` (the series and author grouping, also used by author collections)
and `lib/seriesLayout.ts` (all pure, with tests). The amber colour is the
`missing` token in `global.css`.

## After updating the app

The wave fill and the new Library layout use each cover's main colour. Books that
were already on the phone get their colour the next time the library syncs, so
open the Library and pull down to refresh once. Until then those covers use a
steady muted colour.

The web library has the same "Titles under covers" switch in Preferences, Books.
Audiobook cards show the title and author on the waves; every other card has no
text under it unless that switch is on.

## Home sections

Home shows three 3 column grids under the currently reading strip: To Read
(first 6, button "Read More"), Recently Added (first 9, button "All") and
Recently Completed (first 6, button "More"). A section with no books renders
nothing and its button is hidden when everything already fits. The buttons open
`shelf/[type]` with type `to-read`, `start-reading` or `completed`. Rules and
limits live in `lib/homeSections.ts` (tests in `lib/homeSections.test.ts`).
Recently Completed is ordered by the last reading position timestamp, because
the local data has no time for when a status was set.

To Read is manual. Books with no status on the server now keep no local status
(the sync used to turn them into "To read"). The book page and the selection
bar add "Add to To Read" / "Remove from To Read"; adding sets the local status
(pushed by the status sync), removing sends status null to the server and then
deletes the local status, so it needs a connection. Selecting is now allowed
for any book on a server; Drive and Kindle still only take books with an ebook.

After the update that added the To Read section, books you never marked are no
longer in To Read (the first sync removes the old automatic marking). Mark a book
with "Add to To Read" on its page, or select several books in the library and use
"Add N to To Read".

## Add to collection and author collections

- **Add to collection.** The selection bar's bottom row has a round Drive
  button, a round Kindle button (each only where it applies) and a wide "Add to
  collection" button. A caption above the row keeps the counts. The button opens
  the `add-to-collection` form sheet (`components/AddToCollectionSheet.tsx`):
  search, filter chips, "Create new...", and one mixed list of collections,
  series, genres and authors built from the local books
  (`lib/addToCollection.ts`, pure, with tests). Same names merge (authors by
  `normaliseAuthorName`, series by `normaliseSeriesName`), and an item on two
  servers is one row. Nothing is ever removed; books already in the item are
  left out.
- **Server routes:** collection `POST /collections` then `POST
/collections/books`; series `POST /series/books` (a new series numbers the
  books 1..N in selection order, an existing one continues after its highest
  whole position); genre `POST /books/tags`; author `POST /books/creators` with
  role `aut` (asks for confirmation first). A 403 shows a permission message.
  After a change the app re-reads the books of that server so the sync updates
  the local tables.
- **Author collections.** Home shows an "Authors" section after the user's own
  collections: every author with two or more books (all credited authors count,
  spellings merged), as stacked covers with "N books, M series"
  (`lib/authorCollections.ts`). Tap one for its series and the books in
  no series (`author-collection/[author]`). "All N" opens `author-collections`.
  Nothing is stored.

## Unread status (server and phone)

Before, every new book got the library default status "To read", so a book the
user had marked could not be told apart from one that merely arrived.

- **Server.** Migration `134_unread_status.sql` adds a status "Unread", makes
  it the library default, and **converts every existing "To read" row of every
  user to "Unread", once**. After that, "To read" only means books somebody
  marked. If the statuses were renamed and no "To read" exists, the conversion
  is skipped; a status already named "Unread" is reused. A user's personal
  default-status setting (if any) is not touched. Starting a book (progress or
  position upload) moves a book with no status, "Unread" or "To read" to
  "Reading", and to "Read" at 98%, as it did for "To read". Next up in a series
  still only takes books explicitly marked "To read". Unread is a well-known
  status (cannot be deleted) and is listed first: Unread, To read, Reading,
  Read, then custom ones.
- **Phone.** To Read on Home shows only "To read". The add/remove action adds
  to To Read for Unread and status-less books and removes for "To read". A
  server book with no status keeps none locally. A status name the phone does
  not know (such as "Unread" or a custom one) is created locally during sync
  instead of falling back to the default, and phone migration
  `1793200000000_add_unread_status` adds "Unread" so it shows in the "Move to"
  menus. Books imported on the phone still start as "To read" (unchanged).
- Not run on a real device, browser or NAS. Check after the server is updated
  that Home To Read shrinks to the books you had marked (all old "To read"
  books are now Unread, so it starts empty until you mark some).

## Web book card: one cover and format chips

On the web grid, a book with both formats (or a synced read-aloud) now shows one
tall ebook cover, not the pile of two covers. Small round chips at the top right
of the cover show what the book has: an open book for an ebook, headphones for
an audiobook, both for a joined book, and a third read-aloud chip when the book
is a synced read-aloud (still hidden on a phone-width screen, as the old badge
was). The chips are display only (no clicks), sit under the selection checkbox
and are hidden at the smallest card size. Audiobook-only cards keep their wave
cover. The list view and the book page (which still use the two-cover pile) are
unchanged. Code: `FormatChips` in
`app/(v3)/v3/_/components/books/Grid/BookCard.tsx`. Not seen running.

## Title clean-up (server, Settings, Metadata)

Strips leftovers from titles and keeps the old ones so it can be undone.
Nothing runs by itself: open Settings, Metadata, "Clean up titles", press
Preview (old title, new title, why; 50 per page), then "Apply to all N" (asks to
confirm). "Undo last clean-up" puts the old titles back, except books whose
title you changed since.

- **Rules** (`src/titleCleanup.ts`, pure, tested): removes "(Unabridged)",
  "[Audiobook]", "- Unabridged" style noise (only the words unabridged,
  abridged, audiobook, audio book, edition, version); removes a leading number
  only when zero padded ("01 ", "02. ") or equal to the book's series position;
  restores a missing leading The, A or An only when a known title has the same
  words (Hardcover matched title of a sure or accepted row, or the same book in
  the other format with the same author). "1984", "7 Habits", "10 Rules" and
  "2001: A Space Odyssey" are never touched.
- **Server** (`src/database/titleCleanup.ts`, routes under
  `/api/v2/library/title-cleanup`, GET preview, POST apply, POST undo, all need
  the book update permission). Old titles go to `title_cleanup_log` (migration 136) before each batch of 25.
- **Files on disk.** A title is saved with `updateBook`, the same as the book
  edit form. That renames the book's internal asset folder (and the epub inside
  it, when the epub lives there). The apply then queues `queueWritesToFiles`,
  the same call the edit form makes, which rewrites the title inside the book's
  epub and audio files (library files included) and updates their fingerprints.
  So yes: applying this to hundreds of books rewrites those files on the NAS,
  one at a time in the background, and so does the undo. Not run on a real
  library.

## Identify fixes (noisy titles, Accept selected)

- **Matching noisy titles.** Before searching and before scoring, the library
  title goes through the same noise stripping as the title clean-up
  (`cleanLibraryTitle` in `src/hardcover/match.ts`): "(Unabridged)" suffixes, a
  zero padded track number ("01 Eye of the World"), and a number equal to the
  book's series position. A leading The/A/An was already ignored when comparing.
  A prefix before a colon that equals one of the book's own series names
  ("Percy Jackson and the Olympians: the lightning thief") is dropped for the
  comparison only, so that book can be Sure; without the series it is Check.
  The strict rules are unchanged (author required, no summaries, study guides or
  box sets). Books already checked are not looked at again unless you press
  "Check everything again".
- **Accept selected.** On the Check this one tab every row (and every series
  group) has a tick box, nothing ticked at the start, and a button "Accept N
  selected". It calls `POST /api/v2/hardcover/accept` with `{ bookUuids }` and
  applies those books exactly like Accept all (add to the suggested series, add
  genres as tags, mark accepted), only for rows that are Check or Sure at that
  moment. Accept all still only takes the Sure rows. Not seen running.

## Folders with several ebooks (server)

- **Why.** The scanner assumed one book per folder: a folder with more than one
  regular epub was skipped ("multiple epubs of the same kind; skipping until
  cleaned up"), or, if a book already lived there, only the existing books were
  kept. Author-level folders (dozens of epubs) were never imported.
- **Setting.** `multiEpubFolderStrategy` (Settings, Files, Import rules, "Folders
  with several ebooks"): `skip` (default, upstream behaviour) or
  `separate-books`. Global, not per import rule. Can be set in the config file
  like the other settings.
- **Behaviour with `separate-books`** (`listBookCandidates` in
  `src/assets/library/scanner/folder.ts`). Only applies when a folder has more
  than one regular epub or more than one readaloud epub. Every epub becomes its
  own candidate (`ebook` or `readaloud`, marked `standalone`), with the rule's
  collections, import mode and EPUB 2 strategy. Epubs already referenced by a
  book (plain or canonical path) are not emitted as new; their existing
  candidates are kept as before. `existingBook` is never taken from the folder
  owner. Audio files in such a folder are not imported (a warning is logged once
  per folder), because it cannot be known which ebook they belong to. A folder
  with exactly one epub (plus audio) behaves as before, pairing them.
- **Other change.** `scan.ts` links the candidates of one folder to the book that
  the first of them created. That is skipped for `standalone` candidates, or all
  the epubs of an author folder would have collapsed into one book.
- **Not changed, and fine.** Asset directories come from the book title
  (collisions get a suffix), so copy/move/hardlink never clash. Fingerprints and
  ingest are keyed by file path. EPUB 2 backups (`name_epub2.epub`) next to each
  converted file are still ignored by `classifyFolder`.
- **Risks.** The first scan of an author folder creates dozens of books in one
  go, and with an EPUB 2 strategy other than skip converts them all (backup and
  convert writes one backup per file). Folders of one author are scanned by one
  worker, one file after another. When any file in such a folder changes, the
  watcher rescans the whole folder (known books are only re-checked). An
  audiobook stored in the same flat folder is ignored until it gets its own
  folder. Tests: `src/assets/library/__tests__/multi-epub-folders.test.ts`. Not
  seen running on a real library.

## Archive (the backroom)

An archived book stays in the library with all its data (downloads, progress,
bookmarks) but is hidden everywhere except the Archive screen. The Archive is
common to all users: it is stored on the server (`archivedAt` on the book), so
**the server must be the new build**. Against an older server nothing breaks
(no `archivedAt` counts as not archived), but archiving does nothing useful
there.

- **Hidden in one place.** The local book list query (`getBooks`,
  `bookQuery({ archived })` in `database/books.ts`) excludes archived books by
  default, so Home, grids, Series, authors, collections, piles, shelves,
  search, To Read, Now Reading and the Add to collection targets never see
  them. `listArchivedBooks` (RTK Query) returns only archived ones. `getBook`
  (book page, reader, player) is unfiltered, so an archived book opened from the
  Archive still works.
- **Entry points.** Library menu, Archive (after Series). Selection bar:
  an outlined full-width "Move to Archive" button under the Drive, Kindle and
  Add to collection row. In the Archive screen the bar is a single "Move back to
  library" button. The book long-press menu (tiles that are not selectable, such
  as piles) has "Move to Archive" or "Move back to library".
- **Archive screen** (`app/(root)/archive.tsx`): the library grid, ordered by
  first author's name (ignoring case and accents), then series and position, then
  title; books with no author last (`lib/archiveOrder.ts`). The web Archive page
  uses the same plain order, done in SQL with the ordinary author sort, so
  spelling variants of one author are no longer grouped.
  Empty: "Nothing in the Archive."
- **Sync.** The phone lists books with `GET /books?archived=all` so archived
  books are not mistaken for deleted ones. `POST /api/v2/books/archive`
  `{ books, archived }` (permission book update) is sent per server by
  `hooks/useArchiveBooks.ts`; the local rows change at once and are undone for a
  server that refuses. Migration `1793300000000_add_book_archived_at`.
- Pure logic with tests: `lib/archive.ts`, `lib/archiveOrder.ts`.

## Web: Listen plays in the mini player

On the web, the Listen buttons for an audiobook (book detail page hero, Home
hero for audiobook-only books) no longer open `/books/<uuid>/read?mode=audiobook`.
They call `useListenInMiniPlayer()` (`src/app/(v3)/v3/_/hooks/use-listen-in-mini-player.ts`),
which dispatches `readingSession.startBook({ book, requestedMode: "audiobook",
autoplay: true })`. Loading, resuming from the saved position and progress
syncing already live in the `startBook` listener
(`src/store/listeners/bookOpeningListeners.ts`), not in the read page, and the
`<audio>` element is the root-layout singleton, so the floating mini player
appears on whatever page the user is on, in its card or circle state per
`minimizedMiniPlayer`. `autoplay` makes the listener call `play()` after the
playlist is loaded. If the same audiobook is already loaded, Listen only
resumes. Failures (no audiobook, no tracks, load error) show a toast and
nothing navigates. The "Back to the book" arrow in the expanded mini player
still opens the full reader page. Read buttons and direct URLs are unchanged.
Pure decision logic: `src/store/listenRequest.ts` (tests in
`src/store/__tests__/listenRequest.test.ts`).

Listen also forces `minimizedMiniPlayer` to false (expanded card) when it starts
playback, only there. While this audiobook is loaded (playing or paused) the book details hero shows
`HeroPlayerControls` (now playing caption, SpeedMenu, SeekBar, PlayerControls and
a Stop button) INSTEAD of the reading status dropdown and the Listen button; the
Read, Sync and Kindle buttons stay. Status stays reachable from the book's Actions
menu (Set status). Stop pauses, dispatches `playerPositionUpdated` to flush the
position (the regular sync is throttled and `closeMiniPlayer` does not flush), then
`closeMiniPlayer`, so the hero returns to status and Listen. While that hero is shown the floating mini player
for the same book hides itself (`heroPlayerPresence.ts`). The details overlay has
no minimized state of its own.

## Build history

- Build 17 adds Add to collection, author collections and the series number fix.
- Build 18: Series replaces Piles, missing numbers show on Series.
- Build 19: Unread status, home headers with All, Now Reading row.
- Build 20: swipeable piles on Home, Series and the author page.
- Build 21: tap a pile cover opens the book (Read or Listen sheet), swipeable piles.
- Build 22: shuffling piles with real covers behind, a flick swaps the book, a tap opens the pile, series of one are hidden.
- Build 23: Archive (shared backroom) and the library hiding archived books.
- Build 24: Comics list (cover grid per title, large number on each cover); the server lists comics from a folder and serves them over OPDS.
- Build 25: Comics row on the home screen, three columns of titles, pull down to refresh the Comics screens.

## Comics

The server can list comic files (CBZ, CBR) from a folder (`STORYTELLER_COMICS_DIR`,
see applications/web `src/comics`). The phone only lists them: the home menu shows
"Comics" when the server has any (`app/(root)/comics.tsx`), and the home screen has a
Comics row (`components/ComicsShelf.tsx`). The list is three columns of covers, one per
title, with the number of issues; pull down to refresh. A title opens a grid of covers (`app/(root)/comic-series/[key].tsx`)
with the number printed large across each cover's bottom-left corner (V2 for a
volume, 19 for an issue, `lib/comics.ts` sizes it). There is no reading and no
download here: Chunky or another reader opens the same files over the server's
OPDS feed. Covers load from `/api/v2/comics/<uuid>/cover` with the access token.
Comics come from the first configured server.

### Planned

- Comic detail page: tapping a comic inside a title opens an enlarged cover with the
  title, the V or issue number, a description from the internet (Comic Vine, key typed
  in by the user, result cached on the server), page count and format, and the source
  named under the description. No read button and no download. Mock it on the design
  board first.
- Follow titles and fetch new issues on a schedule from a source the user is entitled to
  use (OPDS or RSS). Source not decided yet.
- Random tilt styling on the Comics home row and the title screens, to match the rest.
