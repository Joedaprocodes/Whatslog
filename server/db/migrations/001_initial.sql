-- Whatslog initial schema

CREATE TABLE IF NOT EXISTS owner (
  id         SERIAL PRIMARY KEY,
  wa_jid     TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS groups (
  id             SERIAL PRIMARY KEY,
  wa_jid         TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  is_allowlisted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS group_messages (
  id             SERIAL PRIMARY KEY,
  group_id       INTEGER NOT NULL REFERENCES groups(id),
  wa_message_id  TEXT NOT NULL UNIQUE,
  sender_jid     TEXT NOT NULL,
  body           TEXT,
  media_url      TEXT,
  captured_at    TIMESTAMPTZ NOT NULL,
  claimed_at     TIMESTAMPTZ,
  processed_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_messages_unprocessed
  ON group_messages (processed_at, claimed_at)
  WHERE processed_at IS NULL AND claimed_at IS NULL;

CREATE TABLE IF NOT EXISTS events (
  id                SERIAL PRIMARY KEY,
  title             TEXT NOT NULL,
  date              TIMESTAMPTZ,
  location          TEXT,
  registration_url  TEXT,
  description       TEXT,
  source_message_id INTEGER REFERENCES group_messages(id),
  is_registered     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notes (
  id              SERIAL PRIMARY KEY,
  title           TEXT,
  body            TEXT,
  tags            TEXT[] NOT NULL DEFAULT '{}',
  pinned          BOOLEAN NOT NULL DEFAULT FALSE,
  linked_event_id INTEGER REFERENCES events(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reminders (
  id         SERIAL PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  remind_at  TIMESTAMPTZ NOT NULL,
  sent_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pending_prompts (
  id          SERIAL PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('conflict', 'ambiguous')),
  payload     JSONB NOT NULL,
  resolution  JSONB,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         SERIAL PRIMARY KEY,
  table_name TEXT NOT NULL,
  operation  TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
  row_id     INTEGER NOT NULL,
  actor      TEXT NOT NULL CHECK (actor IN ('bot', 'pwa')),
  payload    JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id         SERIAL PRIMARY KEY,
  token_jti  TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
