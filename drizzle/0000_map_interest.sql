CREATE TABLE IF NOT EXISTS map_interest (
  item_key TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  viewed_at INTEGER,
  saved_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (item_key, visitor_hash)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS map_interest_visitor_updated ON map_interest (visitor_hash, updated_at);
