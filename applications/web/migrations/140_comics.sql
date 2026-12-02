-- Comic files (CBZ, CBR) found in the folder named by STORYTELLER_COMICS_DIR.
-- They are separate from books on purpose: no reading, no progress, no formats
-- to join. Storyteller lists them (grouped by series_key) and serves them over
-- OPDS so a reader such as Chunky can browse and download them.
-- relative_path is the path below the comics folder and identifies the file.
-- missing is set when a file disappears, so it can come back without a new row.
CREATE TABLE IF NOT EXISTS comic (
  uuid TEXT PRIMARY KEY,
  relative_path TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  format TEXT NOT NULL,
  title TEXT NOT NULL,
  series_title TEXT NOT NULL,
  series_key TEXT NOT NULL,
  volume INTEGER,
  issue_number REAL,
  subtitle TEXT,
  page_count INTEGER,
  size_bytes INTEGER NOT NULL,
  mtime_ms INTEGER NOT NULL,
  cover_path TEXT,
  missing INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comic_series_key ON comic (series_key);
