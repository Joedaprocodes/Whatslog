# Design Document — Whatslog

## Overview

Whatslog is a self-hosted WhatsApp assistant and Progressive Web App (PWA) that monitors allowlisted WhatsApp group chats, extracts structured events and notes from messages and flyer images using Gemini 1.5 Flash, and surfaces them in a Neubrutalism-styled mobile-first dashboard.

The application runs as a **single Render Web Service** that hosts three cooperating subsystems in one Node.js process:

1. **Express API** — authenticated REST API backing the PWA
2. **Baileys WhatsApp Bot** — persistent WebSocket connection to WhatsApp
3. **Background Workers** — `setInterval`-based Scanner and Reminder_Worker

The PWA is a Vite/React SPA served as compiled static files from the same Express process in production, and developed via Vite dev-server proxy in development.

```
┌──────────────────────────────────────────────────────────────────┐
│                   Render Web Service (Node.js)                   │
│                                                                  │
│  ┌─────────────┐  ┌──────────────────┐  ┌───────────────────┐   │
│  │ Express API │  │  Baileys Bot     │  │ Background Workers│   │
│  │  /api/*     │  │  WA WebSocket    │  │  Scanner          │   │
│  │  static/*   │  │  Message Handler │  │  Reminder_Worker  │   │
│  └──────┬──────┘  └───────┬──────────┘  └────────┬──────────┘   │
│         │                 │                       │              │
│         └─────────────────┴───────────────────────┘             │
│                           │                                      │
│                   ┌───────▼──────┐                               │
│                   │  pg Pool     │  ◄── DATABASE_URL             │
│                   │  PostgreSQL  │                               │
│                   └──────────────┘                               │
└──────────────────────────────────────────────────────────────────┘
              ▲                            ▲
              │                            │
   ┌──────────┴──────────┐    ┌────────────┴────────────┐
   │    Browser PWA      │    │   WhatsApp Network       │
   │  Vite/React SPA     │    │   (Baileys WS)           │
   └─────────────────────┘    └──────────────────────────┘
```

**Key technology choices:**

| Concern | Technology |
|---|---|
| Runtime | Node.js 20 LTS, ESM throughout |
| Backend | Express 4, `pg` (node-postgres) |
| WhatsApp | Baileys 6.7.x |
| AI | Google Gemini 1.5 Flash (`@google/generative-ai`) |
| Frontend | React 18, Vite 5, Tailwind CSS v4 |
| PWA | `vite-plugin-pwa` + Workbox |
| Auth | JWT (HttpOnly cookie) + `sessions` table |
| Database | PostgreSQL 15, DIY SQL migration runner |
| Deployment | Single Render Web Service |
| Monorepo | npm workspaces: `client`, `server`, `shared` |

---

## Architecture

### Monorepo Layout

```
whatslog/                          ← repo root
├── package.json                   ← workspace root; npm workspaces: ["client","server","shared"]
├── render.yaml                    ← Render service definition
├── client/                        ← Vite + React PWA
│   ├── package.json               ← "type":"module", react, vite, tailwind, vite-plugin-pwa
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── api/                   ← fetch wrappers per resource
│       ├── components/            ← shared UI primitives
│       ├── features/              ← tab-level feature modules
│       └── styles/                ← CSS custom properties, global resets
├── server/                        ← Node.js + Express + Bot
│   ├── package.json               ← "type":"module", express, pg, baileys, @google/generative-ai
│   ├── index.js                   ← entry: migrations → workers → bot → express
│   ├── config.js                  ← sole config source
│   ├── routes/                    ← one file per API domain
│   ├── middleware/                ← authenticate.js, etc.
│   ├── bot/                       ← Baileys integration
│   ├── workers/                   ← scanner.js, reminderWorker.js
│   ├── extractor/                 ← Gemini integration
│   └── db/
│       ├── pool.js                ← shared pg Pool
│       ├── audit.js               ← writeAudit() helper
│       └── migrations/            ← 001_initial.sql, 002_..., etc.
└── shared/                        ← shared constants / schemas (no runtime deps)
    ├── package.json
    └── src/
        └── constants.js           ← e.g. default config values, operation names
```

### Startup Sequence

```
index.js
  1. await runMigrations()          ← applies pending SQL files
  2. startScanner()                 ← setInterval(scanner, Config.scannerIntervalMs)
  3. startReminderWorker()          ← setInterval(reminderWorker, Config.reminderIntervalMs)
  4. await startBot()               ← Baileys connection; binds Owner_JID if first run
  5. app.listen(PORT)               ← Express HTTP server
```

If migrations or the bot throw a fatal error, the process exits so Render can restart it.

### Module Boundaries

```
server/index.js
  └── imports: config, db/pool, db/migrations, bot/index, workers/*, routes/*, middleware/*

bot/index.js
  └── imports: config, db/pool, db/audit, extractor/index, workers/* (for direct scanner trigger)

routes/*.js
  └── imports: config, db/pool, db/audit, extractor/index

workers/*.js
  └── imports: config, db/pool, db/audit, extractor/index, bot/index (for sendMessage)
```

No circular dependencies: `bot` → `extractor`, `workers` → `bot` (sendMessage only), `routes` → `workers` (never).

---

## Components and Interfaces

### Server-Side Components

#### `server/config.js`

Exports a frozen object with all application settings. Never reads from environment variables — those are read once at process start and accessed via `process.env`.

```js
// Interface
export default {
  botName: 'Whatslog',
  captureEmoji: '📝',
  scannerIntervalMs: 60_000,
  reminderIntervalMs: 60_000,
  maxScanBatchSize: 50,
  timezone: 'Africa/Lagos',
}
```

Environment variables consumed at startup (not in Config):
`DATABASE_URL`, `APP_PASSWORD`, `GEMINI_API_KEY`, `PAIRING_TOKEN`, `PORT`

#### `server/db/pool.js`

Exports a single `pg.Pool` instance used by all server modules.

```js
// Interface
export const pool  // pg.Pool
```

#### `server/db/audit.js`

```js
// Interface
export async function writeAudit({ client, tableName, operation, rowId, actor, payload })
// client: pg.PoolClient (or pool for auto-client)
// operation: 'INSERT' | 'UPDATE' | 'DELETE'
// actor: 'bot' | 'pwa'
// payload: object (JSONB snapshot)
```

#### `server/db/migrations/runMigrations.js`

```js
// Interface
export async function runMigrations()
// Reads /server/db/migrations/*.sql in numeric order,
// applies unapplied files in a single transaction each,
// tracks applied files in schema_migrations table.
// ≤ 30 lines of JS.
```

#### `server/extractor/index.js`

```js
// Interface
export async function extract(input)
// input: { type: 'text', body: string }
//      | { type: 'image', base64: string, mimeType: string }
// returns: { title, date, location, registration_url, description } | null
```

Calls Gemini 1.5 Flash with a structured prompt. Returns `null` on parse failure. Never fabricates `date`.

Prompt template (text path):
```
Extract event details from the following WhatsApp message.
Return a JSON object with keys: title (string|null), date (ISO8601 string|null),
location (string|null), registration_url (string|null), description (string|null).
Do not invent a date if none is present. Return only valid JSON.

Message: <body>
```

Prompt template (image path): same schema, `inlineData` part with `base64`/`mimeType`.

NL command path uses a separate `extractNLCommand(body, context)` function in the same module that returns `{ operation, params }`.

#### `server/bot/index.js`

Manages the Baileys WebSocket connection. Exports `sendMessage(jid, text)` for use by workers and routes.

```js
// Interface
export async function startBot()       // initializes Baileys, registers event handlers
export async function sendMessage(jid, text)  // sends a WhatsApp message
export function getOwnerJid()          // returns current Owner_JID or null
```

Internal event handlers (not exported):
- `messages.upsert` → routes to `handleGroupMessage`, `handleSelfChatMessage`, `handleReaction`
- `connection.update` → reconnect logic, Owner_JID binding on first connect

#### `server/workers/scanner.js`

```js
// Interface
export function startScanner()   // arms setInterval
export function stopScanner()    // clears interval (for testing)
```

Internal `runScannerCycle()`:
1. `SELECT COUNT(*) FROM group_messages WHERE processed_at IS NULL AND claimed_at IS NULL`
2. Early-exit if count = 0
3. `BEGIN; SELECT … FOR UPDATE SKIP LOCKED LIMIT maxScanBatchSize; UPDATE claimed_at = NOW(); COMMIT`
4. For each claimed row: `extract({ type: 'text', body })` → insert Event / conflict / null
5. `UPDATE group_messages SET processed_at = NOW() WHERE id = $1`

#### `server/workers/reminderWorker.js`

```js
// Interface
export function startReminderWorker()
export function stopReminderWorker()
```

Internal `runReminderCycle()`:
1. Query due reminders with joined Event `is_registered`
2. For each: if `is_registered = false` → `sendMessage(ownerJid, alertText)`; always set `sent_at = NOW()`

#### Express Routes (`server/routes/`)

| File | Prefix | Responsibilities |
|---|---|---|
| `auth.js` | `/api/auth` | login, me, logout |
| `events.js` | `/api/events` | CRUD + needs_registration flag |
| `notes.js` | `/api/notes` | CRUD |
| `groups.js` | `/api/groups` | list, patch allowlist |
| `reminders.js` | `/api/reminders` | create, delete |
| `capture.js` | `/api/capture` | flyer upload, confirm |
| `pendingPrompts.js` | `/api/pending-prompts` | list unresolved, resolve |
| `settings.js` | `/api/settings` | relink |

#### `server/middleware/authenticate.js`

Validates JWT from `HttpOnly` cookie. Attaches session payload to `req.session`. Returns 401 on failure. Applied to all routes except `POST /api/auth/login`.

### Client-Side Components

#### App Shell

```
App.jsx
  ├── AuthGate          ← checks /api/auth/me; shows LoginScreen if 401
  └── Layout
        ├── TabBar       ← bottom nav: Home | Calendar | Groups | Settings
        └── <Outlet>     ← React Router v6 nested routes
              ├── HomeTab
              ├── CalendarTab
              ├── GroupsTab
              └── SettingsTab
```

#### Shared UI Primitives (`client/src/components/`)

| Component | Description |
|---|---|
| `Button` | Neubrutalism button with hover/active shadow transitions |
| `Card` | Zero-radius card with configurable shadow tier |
| `Badge` | Inline label with solid border |
| `Modal` | Portal-rendered modal with backdrop |
| `BottomSheet` | Slide-up drawer (Calendar day detail, Event/Note create) |
| `Toggle` | Checkbox-based switch with solid border |
| `FAB` | Floating action button (Home tab) |
| `Spinner` | Loading indicator |
| `Toast` | Transient notification |

#### Feature Modules (`client/src/features/`)

```
home/
  HomeTab.jsx           ← orchestrates feed, pending prompts, FAB
  FeedItem.jsx          ← renders Event or Note card polymorphically
  EventCard.jsx         ← event display with registration badge
  NoteCard.jsx          ← note display with pin indicator
  PendingPromptCard.jsx ← conflict/ambiguity resolution UI
  CreateModal.jsx       ← type-selector + EventForm / NoteForm

calendar/
  CalendarTab.jsx       ← CSS Grid month view
  CalendarGrid.jsx      ← renders days, event dots
  DaySheet.jsx          ← BottomSheet listing events for selected day

groups/
  GroupsTab.jsx
  GroupRow.jsx          ← name + allowlist Toggle

settings/
  SettingsTab.jsx
  BotStatusBadge.jsx
  ThemeToggle.jsx
  AccentPicker.jsx      ← 6 swatches, persists to localStorage

capture/
  FlyerUpload.jsx       ← drag-drop / file input, preview card
  EventPreviewCard.jsx  ← editable fields before confirm
```

#### API Client (`client/src/api/`)

```
client.js       ← base fetch wrapper; handles 401 → redirect to login
events.js       ← getEvents, getEvent, createEvent, updateEvent, deleteEvent
notes.js        ← getNotes, getNote, createNote, updateNote, deleteNote
groups.js       ← getGroups, updateGroup
reminders.js    ← createReminder, deleteReminder
capture.js      ← uploadFlyer, confirmFlyer
pendingPrompts.js ← getPendingPrompts, resolvePrompt
auth.js         ← login, me, logout
settings.js     ← relink
```

---

## Data Models

### Database Tables (PostgreSQL)

#### `owner`
```sql
CREATE TABLE IF NOT EXISTS owner (
  id         SERIAL PRIMARY KEY,
  wa_jid     TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `groups`
```sql
CREATE TABLE IF NOT EXISTS groups (
  id              SERIAL PRIMARY KEY,
  wa_jid          TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  is_allowlisted  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `group_messages`
```sql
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
```

#### `events`
```sql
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
```

#### `notes`
```sql
CREATE TABLE IF NOT EXISTS notes (
  id              SERIAL PRIMARY KEY,
  title           TEXT NOT NULL,
  body            TEXT,
  tags            TEXT[] NOT NULL DEFAULT '{}',
  pinned          BOOLEAN NOT NULL DEFAULT FALSE,
  linked_event_id INTEGER REFERENCES events(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `reminders`
```sql
CREATE TABLE IF NOT EXISTS reminders (
  id         SERIAL PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  remind_at  TIMESTAMPTZ NOT NULL,
  sent_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `pending_prompts`
```sql
CREATE TABLE IF NOT EXISTS pending_prompts (
  id          SERIAL PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('conflict', 'ambiguous')),
  payload     JSONB NOT NULL,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `audit_logs`
```sql
CREATE TABLE IF NOT EXISTS audit_logs (
  id          SERIAL PRIMARY KEY,
  table_name  TEXT NOT NULL,
  operation   TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
  row_id      INTEGER NOT NULL,
  actor       TEXT NOT NULL CHECK (actor IN ('bot', 'pwa')),
  payload     JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `sessions`
```sql
CREATE TABLE IF NOT EXISTS sessions (
  id         SERIAL PRIMARY KEY,
  token_jti  TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### TypeScript / JSDoc Shapes (shared)

```js
// shared/src/constants.js

export const EVENT_SCHEMA_FIELDS = ['title','date','location','registration_url','description']
export const NOTE_SCHEMA_FIELDS  = ['title','body','tags','pinned','linked_event_id']
export const AUDIT_OPERATIONS    = ['INSERT','UPDATE','DELETE']
export const AUDIT_ACTORS        = ['bot','pwa']
export const PENDING_PROMPT_TYPES = ['conflict','ambiguous']
```

### API Response Shapes

#### Event (GET response)
```json
{
  "id": 1,
  "title": "Hackathon 2025",
  "date": "2025-09-20T09:00:00Z",
  "location": "Lagos Tech Hub",
  "registration_url": "https://example.com/register",
  "description": "Annual hackathon for Lagos developers",
  "source_message_id": 42,
  "is_registered": false,
  "needs_registration": true,
  "created_at": "2025-07-01T10:00:00Z",
  "updated_at": "2025-07-01T10:00:00Z"
}
```

#### Note (GET response)
```json
{
  "id": 3,
  "title": "Talk notes",
  "body": "Key points from the opening keynote...",
  "tags": ["tech", "AI"],
  "pinned": true,
  "linked_event_id": 1,
  "created_at": "2025-07-01T11:00:00Z",
  "updated_at": "2025-07-01T11:00:00Z"
}
```

---

## API Design

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/login` | None | Password login → set JWT HttpOnly cookie |
| GET | `/api/auth/me` | Required | Returns session payload |
| POST | `/api/auth/logout` | Required | Clears cookie, revokes session |

**Login flow:**
1. Compare `password` to `APP_PASSWORD` using `crypto.timingSafeEqual`
2. Generate JWT: `{ jti: uuid(), iat, exp: +24h }`
3. Insert `sessions` row with `token_jti` and `expires_at`
4. Set `Set-Cookie: token=<jwt>; HttpOnly; SameSite=Strict; Path=/`

**Authenticate middleware:**
1. Read `token` from cookies
2. Verify JWT signature + expiry
3. Query `sessions` for `token_jti` where `revoked = false` and `expires_at > NOW()`
4. 401 on any failure

### Events

| Method | Path | Description |
|---|---|---|
| GET | `/api/events` | All events, `created_at DESC` |
| GET | `/api/events/:id` | Single event; 404 if missing |
| POST | `/api/events` | Create; 201 + audit log |
| PATCH | `/api/events/:id` | Partial update; 200 + audit log |
| DELETE | `/api/events/:id` | Delete; 204 + audit log |

`needs_registration` is computed: `registration_url IS NOT NULL AND is_registered = false`.

### Notes

| Method | Path | Description |
|---|---|---|
| GET | `/api/notes` | All notes, `pinned DESC, created_at DESC` |
| GET | `/api/notes/:id` | Single note; 404 if missing |
| POST | `/api/notes` | Create; 201 + audit log |
| PATCH | `/api/notes/:id` | Partial update; 200 + audit log |
| DELETE | `/api/notes/:id` | Delete; 204 + audit log |

### Groups

| Method | Path | Description |
|---|---|---|
| GET | `/api/groups` | All groups |
| PATCH | `/api/groups/:id` | Toggle `is_allowlisted`; audit log |

### Reminders

| Method | Path | Description |
|---|---|---|
| POST | `/api/reminders` | Create; body: `{ event_id, remind_at }` |
| DELETE | `/api/reminders/:id` | Delete |

### Capture

| Method | Path | Description |
|---|---|---|
| POST | `/api/capture/flyer` | `multipart/form-data`; returns extracted preview (no DB write) |
| POST | `/api/capture/flyer/confirm` | Inserts Event from confirmed preview; 201 + audit log |

Flyer upload uses `multer({ storage: multer.memoryStorage() })`. File buffer → `base64`. Returns HTTP 422 when Extractor returns `null`.

### Pending Prompts

| Method | Path | Description |
|---|---|---|
| GET | `/api/pending-prompts` | All where `resolved_at IS NULL` |
| POST | `/api/pending-prompts/:id/resolve` | Apply resolution; 409 if already resolved |

Resolution logic for `type = 'conflict'`:
- `resolution.choice = 'update'` → UPDATE existing event
- `resolution.choice = 'create'` → INSERT new event
- `resolution.choice = 'ignore'` → no event mutation

Resolution logic for `type = 'ambiguous'`:
- Execute the operation identified by `resolution.operationIndex`

Both paths: set `resolved_at = NOW()`, write audit log.

### Settings

| Method | Path | Description |
|---|---|---|
| POST | `/api/settings/relink` | Validates `PAIRING_TOKEN`; clears auth_state + owner table |

Requires `Authorization: Bearer <PAIRING_TOKEN>` header (not the session JWT).

---

## Bot Message Flow

### Incoming Message Routing

```
Baileys messages.upsert
      │
      ├─ message from group JID?
      │       ├─ group is_allowlisted?  NO  → discard
      │       │            YES
      │       │             ↓
      │       │   INSERT group_messages (body, media_url, group_id)
      │       └─ reaction == CaptureEmoji && sender == Owner_JID?
      │                    YES → extract(text) → Event/conflict/null → DM Owner
      │
      └─ message from Owner self-chat?
              ├─ has BotName prefix?
              │       YES → extractNLCommand() → dispatch operation
              └─ is image (no BotName prefix)?
                       YES → extract(image) → Event/conflict/null → DM Owner
```

### Conflict Handling

```
extract() returns non-null result
      │
      ├─ MATCH: SELECT * FROM events WHERE title = $1 OR source_message_id = $2
      │
      ├─ no match → INSERT events → writeAudit
      │
      └─ match found
              ↓
        INSERT pending_prompts (type='conflict', payload={existing, incoming})
        writeAudit
        sendMessage(ownerJid, conflictPromptText)
```

Conflict prompt text:
```
⚠️ Possible duplicate event detected.

Existing: "<title>" on <date>
Incoming: "<title>" on <date>

Reply with:
1. Update existing
2. Create new
3. Ignore
```

### NL Command Dispatch

```
extractNLCommand(body) → { operation, params }
      │
      ├─ operation = 'create_event'    → INSERT events
      ├─ operation = 'update_event'    → PATCH events/:id
      ├─ operation = 'delete_event'    → DELETE events/:id
      ├─ operation = 'create_note'     → INSERT notes
      ├─ operation = 'update_note'     → PATCH notes/:id
      ├─ operation = 'delete_note'     → DELETE notes/:id
      ├─ operation = 'mark_registered' → UPDATE events SET is_registered = true
      ├─ operation = 'set_reminder'    → INSERT reminders
      ├─ operation = 'toggle_allowlist'→ UPDATE groups SET is_allowlisted = !current
      ├─ operation = 'recap'           → runRecap(params)
      └─ operation = 'ambiguous'       → INSERT pending_prompts (type='ambiguous')
                                         sendMessage(ownerJid, numberedOptions)
```

### Recap Flow

```
runRecap({ timeWindow, groupJid })
  1. Resolve timeWindow → { start, end } using Config.timezone (Intl or luxon)
  2. SELECT body FROM group_messages
     WHERE group_id = <groupId> AND captured_at BETWEEN start AND end
     ORDER BY captured_at ASC LIMIT 200
  3. rows.length = 0 → reply "No messages found in that period."
  4. rows.length > 0 → Gemini request with concatenated bodies, ask for plain-text summary
  5. sendMessage(originatingChatJid, summary)
```

### Pending Prompt Resolution via WhatsApp

The bot listens for numeric replies in Owner self-chat and matches them against the most recent unresolved `pending_prompts` row:

```
owner self-chat message is "1" | "2" | "3"
      │
      └─ SELECT * FROM pending_prompts
         WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 1
              │
              ├─ type = 'conflict' → dispatch conflict resolution
              └─ type = 'ambiguous' → dispatch chosen operation
```

---

## Worker Design

### Scanner Worker

```
startScanner()
  setInterval(runScannerCycle, Config.scannerIntervalMs)

runScannerCycle():
  const { count } = await pool.query(
    'SELECT COUNT(*)::int AS count FROM group_messages WHERE processed_at IS NULL AND claimed_at IS NULL'
  )
  if (count === 0) return

  // Claim batch
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(`
      SELECT id, body, media_url, group_id FROM group_messages
      WHERE processed_at IS NULL AND claimed_at IS NULL
      FOR UPDATE SKIP LOCKED
      LIMIT $1
    `, [Config.maxScanBatchSize])
    const ids = rows.map(r => r.id)
    await client.query(
      `UPDATE group_messages SET claimed_at = NOW() WHERE id = ANY($1)`,
      [ids]
    )
    await client.query('COMMIT')

    // Process outside transaction
    for (const row of rows) {
      const result = await extract({ type: 'text', body: row.body })
      if (result) {
        await upsertEventWithConflictCheck(result, row.id, 'bot')
      }
      await pool.query(
        `UPDATE group_messages SET processed_at = NOW() WHERE id = $1`,
        [row.id]
      )
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
```

### Reminder Worker

```
startReminderWorker()
  setInterval(runReminderCycle, Config.reminderIntervalMs)

runReminderCycle():
  const { rows } = await pool.query(`
    SELECT r.id, r.event_id, e.title, e.date, e.registration_url, e.is_registered
    FROM reminders r
    JOIN events e ON e.id = r.event_id
    WHERE r.remind_at <= NOW() AND r.sent_at IS NULL
  `)
  for (const r of rows) {
    if (!r.is_registered) {
      const msg = buildReminderMessage(r)
      await sendMessage(getOwnerJid(), msg)
    }
    await pool.query(
      `UPDATE reminders SET sent_at = NOW() WHERE id = $1`,
      [r.id]
    )
  }
```

Reminder message format:
```
⏰ Reminder: "<title>"
📅 <date>
<if registration_url> 👉 Register: <registration_url>
```

---

## Frontend Component Tree

```
index.html
  └── <div id="root">
        └── App.jsx
              └── QueryClientProvider (TanStack Query)
                    └── AuthProvider
                          ├── LoginScreen         (unauthenticated)
                          └── Layout              (authenticated)
                                ├── TopBar        (title + icons)
                                ├── <Outlet>
                                │     ├── HomeTab
                                │     │     ├── PendingPromptList
                                │     │     │     └── PendingPromptCard × N
                                │     │     ├── FeedList
                                │     │     │     └── FeedItem × N
                                │     │     │           ├── EventCard
                                │     │     │           └── NoteCard
                                │     │     └── FAB → CreateModal
                                │     │               ├── TypeSelector
                                │     │               ├── EventForm
                                │     │               └── NoteForm
                                │     ├── CalendarTab
                                │     │     ├── CalendarGrid
                                │     │     │     └── DayCell × 28-31
                                │     │     └── DaySheet (BottomSheet)
                                │     │           └── EventCard × N
                                │     ├── GroupsTab
                                │     │     └── GroupRow × N
                                │     │           └── Toggle
                                │     └── SettingsTab
                                │           ├── BotStatusBadge
                                │           ├── ConfigFields
                                │           ├── ThemeToggle
                                │           ├── AccentPicker
                                │           └── RelinkButton
                                └── TabBar
                                      └── TabItem × 4
```

### State Management

TanStack Query manages all server state (events, notes, groups, pending prompts). `QueryClient` invalidates the relevant query key after mutations.

Local UI state (modal open, selected day, theme) uses React `useState`/`useContext`.

Theme and accent color are stored in `localStorage` and applied to `document.documentElement` via `useEffect` on mount and change:

```js
// theme
document.documentElement.setAttribute('data-theme', theme) // 'light' | 'dark'
// accent
document.documentElement.style.setProperty('--color-accent', accentHex)
```

---

## Design System Implementation

### Tailwind CSS v4 Configuration

Tailwind CSS v4 uses a CSS-first config in `client/src/styles/globals.css`:

```css
@import "tailwindcss";

@theme {
  /* ── Neubrutalism tokens ── */
  --color-offwhite:  #FFFDF5;
  --color-yellow:    #FFD23F;
  --color-coral:     #FF6B6B;
  --color-sky:       #74B9FF;
  --color-green:     #88D498;
  --color-orange:    #FFA552;
  --color-lavender:  #B8A9FA;

  --color-dark-bg:      #111111;
  --color-dark-surface: #1e1e1e;

  /* Accent (overridden by JS) */
  --color-accent: #FFD23F;

  /* Borders */
  --border-width: 3px;
  --border-color-light: #000000;
  --border-color-dark:  #FFFDF5;

  /* Shadows (zero blur, hard offset) */
  --shadow-sm:  3px  3px 0 0 currentColor;
  --shadow-md:  5px  5px 0 0 currentColor;
  --shadow-lg:  8px  8px 0 0 currentColor;
  --shadow-xl: 12px 12px 0 0 currentColor;

  /* Radius */
  --radius: 0;

  /* Typography */
  --font-display:  'Syne', sans-serif;
  --font-heading:  'Space Grotesk', sans-serif;
  --font-body:     'Inter', sans-serif;
  --font-mono:     'Space Mono', monospace;
}

/* Light mode defaults */
:root {
  --color-bg:      var(--color-offwhite);
  --color-surface: #FFFFFF;
  --color-text:    #000000;
  --border-color:  var(--border-color-light);
}

/* Dark mode via data-theme attribute */
[data-theme="dark"] {
  --color-bg:      var(--color-dark-bg);
  --color-surface: var(--color-dark-surface);
  --color-text:    var(--color-offwhite);
  --border-color:  var(--color-dark-bg);
}
```

Google Fonts loaded in `index.html`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@800&family=Space+Grotesk:wght@700&family=Inter:wght@400&family=Space+Mono&display=swap" rel="stylesheet">
```

### Component Styling Patterns

**Button:**
```jsx
// base classes using Tailwind v4 utilities + CSS vars
<button className="
  border-[length:var(--border-width)] border-[color:var(--border-color)]
  shadow-[var(--shadow-md)]
  font-[family-name:var(--font-body)]
  rounded-[var(--radius)]
  bg-[var(--color-accent)]
  transition-transform
  hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]
  active:translate-x-[3px] active:translate-y-[3px] active:shadow-none
">
```

**Card:**
```jsx
<div className="
  border-[length:var(--border-width)] border-[color:var(--border-color)]
  shadow-[var(--shadow-md)]
  bg-[var(--color-surface)]
  rounded-[var(--radius)]
  hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]
  transition-transform
">
```

### Neubrutalism Shadow Tiers

| Tier | Offset | Use |
|---|---|---|
| `sm` | 3px 3px | Small labels, toggles |
| `md` | 5px 5px | Cards, buttons (default) |
| `lg` | 8px 8px | Modal frames, featured cards |
| `xl` | 12px 12px | FAB, hero elements |

Hover upgrade: `md` → `lg`, `lg` → `xl`. Active/press collapses to `none` with `(3px, 3px)` translate.

### Calendar Grid

Implemented as CSS Grid with 7 columns:

```css
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  border: var(--border-width) solid var(--border-color);
}
.calendar-day {
  border: var(--border-width) solid var(--border-color);
  min-height: 48px;
  position: relative;
}
.calendar-dot {
  width: 6px; height: 6px;
  background: var(--color-accent);
  border-radius: 50%;   /* exception: dot is round for readability */
}
```

---

## PWA Setup

### `vite.config.js` (client)

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        runtimeCaching: [{
          urlPattern: /^\/api\//,
          handler: 'NetworkFirst',
          options: { cacheName: 'api-cache' }
        }]
      },
      manifest: {
        name: 'Whatslog',
        short_name: 'Whatslog',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFFDF5',
        theme_color: '#FFD23F',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    })
  ],
  server: {
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
})
```

All compiled static assets are precached automatically by `vite-plugin-pwa`'s Workbox integration.

### iOS Meta Tags (`index.html`)

```html
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Whatslog">
<link rel="apple-touch-icon" href="/icon-192.png">
```

---

## Deployment Configuration

### `render.yaml`

```yaml
services:
  - type: web
    name: whatslog
    runtime: node
    buildCommand: npm run build
    startCommand: node server/index.js
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        fromDatabase:
          name: whatslog-db
          property: connectionString
      - key: APP_PASSWORD
        sync: false
      - key: GEMINI_API_KEY
        sync: false
      - key: PAIRING_TOKEN
        sync: false
      - key: PORT
        value: 10000

databases:
  - name: whatslog-db
    plan: starter
```

### Root `package.json` (workspace root)

```json
{
  "name": "whatslog",
  "type": "module",
  "workspaces": ["client", "server", "shared"],
  "scripts": {
    "build": "npm run build --workspace=client",
    "dev": "concurrently \"npm run dev --workspace=client\" \"npm run dev --workspace=server\"",
    "start": "node server/index.js"
  }
}
```

### Static File Serving (`server/index.js`)

```js
if (process.env.NODE_ENV === 'production') {
  const clientDist = new URL('../client/dist', import.meta.url).pathname
  app.use(express.static(clientDist))
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'))
  })
}
```

The `*` catch-all is registered after all `/api/*` routes to ensure API routes take precedence.

---

## Error Handling

### API Error Responses

All API errors return JSON: `{ error: string, detail?: string }`.

| Scenario | HTTP Status |
|---|---|
| Invalid/missing auth | 401 |
| Wrong PAIRING_TOKEN | 403 |
| Resource not found | 404 |
| Already resolved prompt | 409 |
| Flyer extraction failed | 422 |
| Validation error (bad body) | 400 |
| Server / DB error | 500 |

A global error middleware in Express catches unhandled errors and returns 500 without leaking stack traces in production.

### Bot Error Handling

- Baileys connection drops trigger automatic reconnect with exponential back-off (built into Baileys via `connection.update`).
- Extractor failures (network, parse) are logged and return `null`; the Scanner marks `processed_at` anyway to avoid re-processing.
- Worker errors are caught per-cycle; a failed cycle does not stop the interval.

### Database Error Handling

- All queries use the shared `pool` with automatic connection management.
- Transactions use `try/catch/finally` with `ROLLBACK` on error and `client.release()` in `finally`.
- Migration failures at startup throw, causing process exit and Render restart.

---

## Testing Strategy

### Unit Tests

Unit tests cover pure logic layers using Vitest (server) and Vitest + React Testing Library (client):

- `extract()` with mocked `@google/generative-ai`: verify schema mapping, null-on-parse-failure, no fabricated date
- `runMigrations()` with an in-memory mock of `pg.Pool`: verify skip-if-exists, transaction wrapping, ordering
- Conflict detection logic: given two events, verify Pending_Prompt creation vs. direct insert
- NL command dispatch: verify operation routing from `extractNLCommand` output
- API route handlers (supertest): login/logout, CRUD operations, audit log writes, 404/409 paths
- `needs_registration` flag computation
- Reminder worker: due reminders fire sendMessage; registered events do not
- Scanner worker: claimed_at set before processing; processed_at set after

### Integration Tests

Integration tests run against a real PostgreSQL instance (provisioned in CI via Docker):

- Full login → auth/me → logout cycle
- Event creation via API and retrieval; audit log row verified
- Scanner cycle: insert group_messages rows → run cycle → verify events created
- Reminder worker: insert due reminder → run cycle → verify sent_at set
- Conflict flow: insert duplicate event → verify pending_prompt row

### Property-Based Tests

See Correctness Properties section below. Property tests use [fast-check](https://github.com/dubzzz/fast-check) (Node.js / browser).

Each property test runs a minimum of **100 iterations**.

Tag format in test files: `// Feature: whatslog, Property N: <property_text>`

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Scanner claimed_at set before processing

*For any* batch of unprocessed group_messages rows, after the Scanner claims them, every claimed row SHALL have `claimed_at IS NOT NULL` before `processed_at` is set.

**Validates: Requirements 10.5**

### Property 2: Scanner marks processed_at regardless of extraction result

*For any* claimed group_messages row, after the Scanner processes it (whether the Extractor returns a result or null), that row SHALL have `processed_at IS NOT NULL`.

**Validates: Requirements 10.6, 10.7**

### Property 3: Extractor returns null or complete schema

*For any* text or image input to `extract()`, the return value SHALL be either `null` or an object containing exactly the keys `{ title, date, location, registration_url, description }` with no additional required fields.

**Validates: Requirements 12.2, 12.3, 12.4**

### Property 4: Extractor never fabricates a date

*For any* input to `extract()` that contains no recognisable date string, the returned object's `date` field SHALL be `null`.

**Validates: Requirements 12.5**

### Property 5: Conflict creates Pending_Prompt, not duplicate Event

*For any* incoming extracted event whose `title` matches an existing Event row's `title`, the system SHALL insert a Pending_Prompt row and SHALL NOT insert a new Event row until the prompt is resolved.

**Validates: Requirements 11.1**

### Property 6: Audit log written for every events/notes/groups mutation

*For any* INSERT, UPDATE, or DELETE operation on the `events`, `notes`, `reminders`, `groups`, or `pending_prompts` tables performed via the API, an `audit_logs` row SHALL exist with the matching `table_name`, `operation`, `row_id`, and `actor`.

**Validates: Requirements 20.1, 20.2**

### Property 7: Notes ordering invariant

*For any* collection of Note rows, the result of `GET /api/notes` SHALL list all pinned notes before all unpinned notes, and within each group notes SHALL be ordered by `created_at DESC`.

**Validates: Requirements 14.1**

### Property 8: needs_registration flag derivation

*For any* Event row, the `needs_registration` field in the API response SHALL be `true` if and only if `registration_url IS NOT NULL` AND `is_registered = false`.

**Validates: Requirements 13.10**

### Property 9: Pending_Prompt resolved_at idempotence guard

*For any* Pending_Prompt row that already has `resolved_at IS NOT NULL`, calling `POST /api/pending-prompts/:id/resolve` SHALL return HTTP 409 and SHALL NOT modify the row's `resolved_at` or any related event data.

**Validates: Requirements 19.4**

### Property 10: Migration runner applies each file exactly once

*For any* set of migration SQL files, running `runMigrations()` multiple times SHALL produce the same final schema_migrations contents as running it once; files applied in the first run SHALL be skipped in subsequent runs.

**Validates: Requirements 3.4, 3.5**
