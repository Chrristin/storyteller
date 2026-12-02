import { randomUUID } from "node:crypto"

import { sql } from "kysely"

import { db } from "@/database/connection"

/**
 * Comic files (migration 140). Raw SQL on purpose, like the other small
 * tables: it keeps the table out of the generated schema types. Every select
 * aliases its columns, so the names do not depend on the camel-case plugin.
 */

export type Comic = {
  uuid: string
  relativePath: string
  filename: string
  format: string
  title: string
  seriesTitle: string
  seriesKey: string
  volume: number | null
  issueNumber: number | null
  subtitle: string | null
  pageCount: number | null
  sizeBytes: number
  mtimeMs: number
  coverPath: string | null
  missing: boolean
  updatedAt: string
}

export type ComicSeries = {
  seriesKey: string
  seriesTitle: string
  count: number
  /** The comic whose cover stands for the series. */
  coverUuid: string
}

// the database plugins may already turn 0/1 into a boolean, so accept both
type ComicRow = Omit<Comic, "missing"> & { missing: number | boolean }

const COMIC_COLUMNS = sql`
  uuid,
  relative_path AS "relativePath",
  filename,
  format,
  title,
  series_title AS "seriesTitle",
  series_key AS "seriesKey",
  volume,
  issue_number AS "issueNumber",
  subtitle,
  page_count AS "pageCount",
  size_bytes AS "sizeBytes",
  mtime_ms AS "mtimeMs",
  cover_path AS "coverPath",
  missing,
  updated_at AS "updatedAt"`

const toComic = (row: ComicRow): Comic => ({
  ...row,
  missing: Boolean(row.missing),
})

export type ComicUpsert = {
  relativePath: string
  filename: string
  format: string
  title: string
  seriesTitle: string
  seriesKey: string
  volume: number | null
  issueNumber: number | null
  subtitle: string | null
  pageCount: number | null
  sizeBytes: number
  mtimeMs: number
  coverPath: string | null
}

export async function getAllComics(): Promise<Comic[]> {
  const { rows } = await sql<ComicRow>`
    SELECT ${COMIC_COLUMNS} FROM comic`.execute(db)
  return rows.map(toComic)
}

export async function getComic(uuid: string): Promise<Comic | null> {
  const { rows } = await sql<ComicRow>`
    SELECT ${COMIC_COLUMNS} FROM comic WHERE uuid = ${uuid}`.execute(db)
  return rows[0] ? toComic(rows[0]) : null
}

/** Adds the file, or updates the row for the same relative path. */
export async function upsertComic(comic: ComicUpsert): Promise<string> {
  const { rows } = await sql<{ uuid: string }>`
    INSERT INTO comic (
      uuid, relative_path, filename, format, title, series_title, series_key,
      volume, issue_number, subtitle, page_count, size_bytes, mtime_ms,
      cover_path, missing
    ) VALUES (
      ${randomUUID()}, ${comic.relativePath}, ${comic.filename}, ${comic.format},
      ${comic.title}, ${comic.seriesTitle}, ${comic.seriesKey}, ${comic.volume},
      ${comic.issueNumber}, ${comic.subtitle}, ${comic.pageCount},
      ${comic.sizeBytes}, ${comic.mtimeMs}, ${comic.coverPath}, 0
    )
    ON CONFLICT (relative_path) DO UPDATE SET
      filename = excluded.filename,
      format = excluded.format,
      title = excluded.title,
      series_title = excluded.series_title,
      series_key = excluded.series_key,
      volume = excluded.volume,
      issue_number = excluded.issue_number,
      subtitle = excluded.subtitle,
      page_count = excluded.page_count,
      size_bytes = excluded.size_bytes,
      mtime_ms = excluded.mtime_ms,
      cover_path = excluded.cover_path,
      missing = 0,
      updated_at = CURRENT_TIMESTAMP
    RETURNING uuid`.execute(db)
  return rows[0]!.uuid
}

export async function setComicsMissing(
  uuids: string[],
  missing: boolean,
): Promise<void> {
  for (let i = 0; i < uuids.length; i += 500) {
    const chunk = uuids.slice(i, i + 500)
    await sql`
      UPDATE comic SET missing = ${missing ? 1 : 0}
      WHERE uuid IN (${sql.join(chunk)})`.execute(db)
  }
}

export async function countComics(): Promise<number> {
  const { rows } = await sql<{ n: number }>`
    SELECT count(*) AS n FROM comic WHERE missing = 0`.execute(db)
  return rows[0]?.n ?? 0
}

/** One entry per series, sorted by title. */
export async function listComicSeries(): Promise<ComicSeries[]> {
  const { rows } = await sql<ComicSeries>`
    SELECT
      series_key AS "seriesKey",
      min(series_title) AS "seriesTitle",
      count(*) AS count,
      (SELECT c2.uuid FROM comic c2
        WHERE c2.series_key = comic.series_key AND c2.missing = 0
        ORDER BY
          CASE WHEN c2.volume IS NOT NULL THEN 0
               WHEN c2.issue_number IS NOT NULL THEN 1 ELSE 2 END,
          coalesce(c2.volume, c2.issue_number, 0), c2.title
        LIMIT 1) AS "coverUuid"
    FROM comic
    WHERE missing = 0
    GROUP BY series_key
    ORDER BY min(series_title) COLLATE NOCASE`.execute(db)
  return rows
}

export async function listComicsInSeries(seriesKey: string): Promise<Comic[]> {
  const { rows } = await sql<ComicRow>`
    SELECT ${COMIC_COLUMNS} FROM comic
    WHERE series_key = ${seriesKey} AND missing = 0`.execute(db)
  return rows.map(toComic)
}
