ALTER TABLE companies ADD COLUMN pending INTEGER NOT NULL DEFAULT 1;
CREATE INDEX companies_pending ON companies(pending) WHERE pending=1;
