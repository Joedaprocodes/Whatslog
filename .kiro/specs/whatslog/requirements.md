# Requirements Document

## Introduction

Whatslog is a single-user, self-hosted WhatsApp assistant and Progressive Web App (PWA) that monitors allowlisted WhatsApp group chats and personal chat, extracts structured events and notes from messages and flyer images using AI, and surfaces them in a Neubrutalism-styled mobile-first dashboard. The system runs as a single Render Web Service backed by PostgreSQL and comprises three cooperating workspaces: a Node.js/Express backend, a Vite/React frontend PWA, and a Baileys-powered WhatsApp bot.

## Glossary

- **System**: The complete Whatslog application (bot + API + PWA) unless a narrower component is named.
- **Bot**: The Baileys WhatsApp client process running inside the Node.js server.
- **API**: The Express HTTP server exposing `/api/*` routes.
- **PWA**: The Vite/React single-page application served to the browser.
- **Owner**: The single authenticated human user who owns the Whatslog instance.
- **Owner_JID**: The WhatsApp JID (Jabber ID) of the Owner, auto-bound on first successful pairing.
- **Config**: The exported object from `/server/config.js`, the sole source of application settings.
- **CaptureEmoji**: The emoji string defined by `Config.captureEmoji` (default `📝`) used to trigger instant capture via reaction.
- **BotName**: The string defined by `Config.botName` (default `Whatslog`) used to prefix natural-language commands in self-chat.
- **Scanner**: The interval-based background worker that processes unprocessed group messages in batches.
- **Extractor**: The Gemini 1.5 Flash integration that parses message text or image content into structured event data.
- **Reminder_Worker**: The interval-based background worker that sends due reminder alerts via WhatsApp.
- **Allowlisted_Group**: A WhatsApp group whose `is_allowlisted` flag is `true` in the `groups` table.
- **Event**: A structured calendar-style item with fields `id`, `title`, `date`, `location`, `registration_url`, `description`, `source_message_id`, `is_registered`, `created_at`, `updated_at`.
- **Note**: A freeform text item with fields `id`, `title`, `body`, `tags`, `pinned`, `linked_event_id`, `created_at`, `updated_at`.
- **Reminder**: A scheduled alert row with fields `id`, `event_id`, `remind_at`, `sent_at`.
- **Pending_Prompt**: A row in `pending_prompts` representing an unresolved conflict or ambiguous command awaiting Owner resolution.
- **Audit_Log**: An immutable record written to `audit_logs` for every data mutation.
- **Migration_Runner**: The startup SQL runner that applies numbered migration files from `/server/db/migrations/`.
- **Session**: A JWT authentication session stored as an HttpOnly cookie, backed by a `sessions` table row.
- **Flyer**: An image uploaded by the Owner via the PWA that may contain event information.
- **Recap**: A plain-text AI-generated summary of recent group messages sent back to the originating WhatsApp chat.
- **NL_Command**: A WhatsApp message sent by the Owner in self-chat, prefixed with `BotName`, interpreted as a natural-language instruction.
- **Neubrutalism**: The visual design system applied to the PWA, characterised by zero border-radius, solid black borders, flat multi-directional shadows, and a canonical color palette.

---

## Requirements

### Requirement 1: Monorepo and Module System

**User Story:** As an Owner, I want the entire application to run as a single deployable unit, so that I can host Whatslog on a single Render Web Service without managing multiple services.

#### Acceptance Criteria

1. THE System SHALL be structured as an npm workspace monorepo containing exactly three workspace packages: `client`, `server`, and `shared`.
2. THE System SHALL use ESM (`"type": "module"`) in every package.
3. WHEN `NODE_ENV` is `production`, THE API SHALL serve the compiled `../client/dist` directory as static files.
4. WHEN `NODE_ENV` is not `production`, THE PWA development server SHALL proxy all `/api/*` requests to the Express server on port 3000.
5. THE System SHALL expose a `render.yaml` file at the repository root that configures a single Render Web Service with build command `npm run build` and start command `node server/index.js`.

---

### Requirement 2: Configuration

**User Story:** As an Owner, I want all application settings in one file, so that I can tune behaviour without hunting across multiple config locations.

#### Acceptance Criteria

1. THE Config SHALL be the sole source of application settings, exported from `/server/config.js`.
2. THE Config SHALL export `botName` with default value `'Whatslog'`.
3. THE Config SHALL export `captureEmoji` with default value `'📝'`.
4. THE Config SHALL export `scannerIntervalMs` with default value `60000`.
5. THE Config SHALL export `reminderIntervalMs` with default value `60000`.
6. THE Config SHALL export `maxScanBatchSize` with default value `50`.
7. THE Config SHALL export `timezone` with default value `'Africa/Lagos'`.
8. THE System SHALL read runtime secrets exclusively from environment variables: `DATABASE_URL`, `APP_PASSWORD`, `GEMINI_API_KEY`, `PAIRING_TOKEN`, and `PORT`.
9. THE System SHALL NOT apply environment-variable overrides to any value exported by Config.

---

### Requirement 3: Database Migrations

**User Story:** As an Owner, I want the database schema to be applied automatically at startup, so that I can deploy to a fresh PostgreSQL instance without manual setup.

#### Acceptance Criteria

1. THE Migration_Runner SHALL execute at server startup before any routes are registered.
2. THE Migration_Runner SHALL create a `schema_migrations` table using `CREATE TABLE IF NOT EXISTS` to track applied migration filenames.
3. THE Migration_Runner SHALL read numbered `.sql` files from `/server/db/migrations/` in ascending numeric order.
4. WHEN a migration filename already exists in `schema_migrations`, THE Migration_Runner SHALL skip that file without error.
5. WHEN a migration filename does not exist in `schema_migrations`, THE Migration_Runner SHALL execute the SQL file and insert the filename into `schema_migrations` within a single database transaction.
6. THE Migration_Runner SHALL be implemented in 30 lines of JavaScript or fewer.
7. THE System SHALL create the following tables via migrations: `owner`, `groups`, `group_messages`, `events`, `notes`, `reminders`, `pending_prompts`, `audit_logs`, `sessions`.
8. ALL migration `CREATE TABLE` statements SHALL use `IF NOT EXISTS` to remain idempotent.

---

### Requirement 4: Authentication

**User Story:** As an Owner, I want password-protected access to the PWA and API, so that the application is not accessible to anyone who does not know the password.

#### Acceptance Criteria

1. THE API SHALL expose `POST /api/auth/login` accepting a JSON body with field `password`.
2. WHEN `POST /api/auth/login` is called with a password matching `APP_PASSWORD`, THE API SHALL generate a JWT, insert a row into `sessions`, and return the token as an HttpOnly cookie.
3. WHEN `POST /api/auth/login` is called with a password that does not match `APP_PASSWORD`, THE API SHALL respond with HTTP 401.
4. THE API SHALL expose `GET /api/auth/me` that returns the Owner's session status.
5. WHEN `GET /api/auth/me` is called with a valid Session cookie, THE API SHALL respond with HTTP 200 and the session payload.
6. WHEN `GET /api/auth/me` is called without a valid Session cookie, THE API SHALL respond with HTTP 401.
7. THE API SHALL expose `POST /api/auth/logout` that clears the Session cookie and marks the `sessions` row as expired.
8. THE System SHALL apply the `authenticate` middleware to all API routes except `POST /api/auth/login`.

---

### Requirement 5: Bot Pairing and Owner Binding

**User Story:** As an Owner, I want the bot to link to my WhatsApp account once and remember it, so that I do not need to reconfigure ownership after restarts.

#### Acceptance Criteria

1. THE Bot SHALL store Baileys auth state in the `./auth_state/` directory on the filesystem.
2. WHEN the Bot connects to WhatsApp for the first time, THE Bot SHALL bind the connected WhatsApp JID as the Owner_JID and persist it in the `owner` table.
3. WHEN the Bot is already paired, THE Bot SHALL load the existing Owner_JID from the `owner` table on startup without requiring re-pairing.
4. THE API SHALL expose `POST /api/settings/relink` gated by the `PAIRING_TOKEN` environment variable.
5. WHEN `POST /api/settings/relink` is called with a valid `PAIRING_TOKEN`, THE API SHALL clear the Baileys auth state and the `owner` table row, triggering a fresh pairing flow.
6. WHEN `POST /api/settings/relink` is called with an invalid or missing `PAIRING_TOKEN`, THE API SHALL respond with HTTP 403.

---

### Requirement 6: Group Discovery and Allowlisting

**User Story:** As an Owner, I want to control which WhatsApp groups the bot monitors, so that only relevant groups contribute messages to the system.

#### Acceptance Criteria

1. WHEN the Bot joins or observes a WhatsApp group, THE Bot SHALL upsert a row in the `groups` table with the group's `wa_jid` and `name`.
2. THE groups table SHALL default `is_allowlisted` to `false` for newly discovered groups.
3. THE API SHALL expose `GET /api/groups` returning all rows from the `groups` table.
4. THE API SHALL expose `PATCH /api/groups/:id` accepting `{ is_allowlisted: boolean }` to toggle the allowlist flag.
5. WHEN `PATCH /api/groups/:id` is called, THE API SHALL write an Audit_Log row with `table_name = 'groups'`, `operation = 'UPDATE'`, and `actor = 'pwa'`.
6. WHILE a group's `is_allowlisted` is `false`, THE Bot SHALL NOT ingest messages from that group into `group_messages`.

---

### Requirement 7: Message Ingestion

**User Story:** As an Owner, I want messages from allowlisted groups to be stored for processing, so that the system can extract events from them.

#### Acceptance Criteria

1. WHEN a message arrives in an Allowlisted_Group, THE Bot SHALL insert a row into `group_messages` with `group_id`, `wa_message_id`, `sender_jid`, `body`, `media_url`, and `captured_at`.
2. THE Bot SHALL set `processed_at` and `claimed_at` to `NULL` on insertion.
3. THE Bot SHALL NOT insert duplicate rows for the same `wa_message_id`.

---

### Requirement 8: Instant Capture — Emoji Reaction

**User Story:** As an Owner, I want to react to a group message with the capture emoji to extract an event immediately, so that I can capture time-sensitive content without waiting for the scanner.

#### Acceptance Criteria

1. WHEN the Owner reacts to a message in an Allowlisted_Group with the CaptureEmoji, THE Bot SHALL pass the message body to the Extractor immediately.
2. WHEN the Extractor returns a non-null result for a CaptureEmoji reaction, THE Bot SHALL insert an Event row (or trigger conflict handling per Requirement 11) and confirm in the Owner's personal chat.
3. WHEN the Extractor returns `null` for a CaptureEmoji reaction, THE Bot SHALL send an error confirmation message in the Owner's personal chat.
4. THE Bot SHALL NOT send any reply into the group chat in response to a CaptureEmoji reaction.

---

### Requirement 9: Instant Capture — Self-Chat Image

**User Story:** As an Owner, I want to send a flyer image to my own WhatsApp chat to extract an event immediately, so that I can capture events from screenshots without using the PWA.

#### Acceptance Criteria

1. WHEN the Owner sends an image to self-chat that is NOT prefixed with BotName, THE Bot SHALL pass the image to the Extractor immediately.
2. WHEN the Extractor returns a non-null result for a self-chat image, THE Bot SHALL insert an Event row (or trigger conflict handling per Requirement 11) and confirm in the Owner's personal chat.
3. WHEN the Extractor returns `null` for a self-chat image, THE Bot SHALL send an error confirmation message in the Owner's personal chat.

---

### Requirement 10: Batched Scanner

**User Story:** As an Owner, I want unprocessed group messages to be automatically extracted on a schedule, so that events are captured even from messages I did not react to.

#### Acceptance Criteria

1. THE Scanner SHALL run on an interval of `Config.scannerIntervalMs` milliseconds.
2. WHEN the Scanner fires, THE Scanner SHALL execute `SELECT COUNT(*) FROM group_messages WHERE processed_at IS NULL AND claimed_at IS NULL`.
3. WHEN the count from criterion 2 is zero, THE Scanner SHALL exit the current interval without calling the Extractor.
4. WHEN the count from criterion 2 is greater than zero, THE Scanner SHALL claim up to `Config.maxScanBatchSize` rows using `SELECT ... FOR UPDATE SKIP LOCKED` within a transaction.
5. WHEN rows are claimed, THE Scanner SHALL set `claimed_at` to the current timestamp for each claimed row before releasing the row-level lock.
6. WHEN the Extractor returns a non-null result for a claimed row, THE Scanner SHALL insert an Event row (or trigger conflict handling per Requirement 11) and set `processed_at` on the `group_messages` row.
7. WHEN the Extractor returns `null` for a claimed row, THE Scanner SHALL set `processed_at` on the `group_messages` row without creating an Event.

---

### Requirement 11: Conflict and Duplicate Handling

**User Story:** As an Owner, I want to be notified when extracted content may duplicate or conflict with an existing event, so that I can decide how to resolve it rather than having the system create silent duplicates.

#### Acceptance Criteria

1. WHEN the Extractor produces an Event that shares a `title` or `source_message_id` with an existing Event row, THE System SHALL insert a Pending_Prompt row with `type = 'conflict'` and `payload` containing both the existing and incoming event data.
2. WHEN a Pending_Prompt of type `conflict` is created, THE Bot SHALL send a prompt message to the Owner's personal chat listing three numbered options: `1. update`, `2. create new`, `3. ignore`.
3. WHEN the Owner replies with `1` to a conflict prompt, THE System SHALL update the existing Event row with the extracted data and set `resolved_at` on the Pending_Prompt row.
4. WHEN the Owner replies with `2` to a conflict prompt, THE System SHALL insert a new Event row and set `resolved_at` on the Pending_Prompt row.
5. WHEN the Owner replies with `3` to a conflict prompt, THE System SHALL set `resolved_at` on the Pending_Prompt row without modifying any Event row.
6. WHILE a Pending_Prompt of type `conflict` has `resolved_at IS NULL`, THE System SHALL accept resolution via either a WhatsApp reply or a PWA action.
7. THE System SHALL wait indefinitely for conflict resolution without auto-resolving or expiring the Pending_Prompt.

---

### Requirement 12: Gemini Extraction

**User Story:** As an Owner, I want the bot to use AI to parse event details from text and images, so that I do not have to manually enter structured data.

#### Acceptance Criteria

1. THE Extractor SHALL call the Gemini 1.5 Flash model with the message text or base64-encoded image content.
2. THE Extractor SHALL instruct Gemini to return a JSON object matching the schema `{ title, date, location, registration_url, description }` with all fields nullable.
3. WHEN Gemini returns a parseable JSON object, THE Extractor SHALL return that object.
4. WHEN Gemini returns output that cannot be parsed into the expected schema, THE Extractor SHALL return `null`.
5. THE Extractor SHALL NOT fabricate a date value; WHEN no date is present in the source content, THE Extractor SHALL return `null` for the `date` field.

---

### Requirement 13: Events API

**User Story:** As an Owner, I want full CRUD access to events via the API, so that the PWA can display, create, edit, and delete events.

#### Acceptance Criteria

1. THE API SHALL expose `GET /api/events` returning all Event rows in reverse-chronological order by `created_at`.
2. THE API SHALL expose `GET /api/events/:id` returning a single Event row.
3. WHEN `GET /api/events/:id` is called with an `id` that does not exist, THE API SHALL respond with HTTP 404.
4. THE API SHALL expose `POST /api/events` accepting a JSON body matching the Event schema (excluding `id`, `created_at`, `updated_at`).
5. WHEN `POST /api/events` is called with valid data, THE API SHALL insert an Event row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 201.
6. THE API SHALL expose `PATCH /api/events/:id` accepting a partial Event JSON body.
7. WHEN `PATCH /api/events/:id` is called with valid data, THE API SHALL update the Event row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 200.
8. THE API SHALL expose `DELETE /api/events/:id`.
9. WHEN `DELETE /api/events/:id` is called, THE API SHALL delete the Event row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 204.
10. WHEN an Event has `registration_url IS NOT NULL` and `is_registered = false`, THE API SHALL include a `needs_registration` flag set to `true` in the response payload.

---

### Requirement 14: Notes API

**User Story:** As an Owner, I want full CRUD access to notes via the API, so that the PWA can display, create, edit, and delete notes.

#### Acceptance Criteria

1. THE API SHALL expose `GET /api/notes` returning all Note rows ordered by `pinned DESC`, `created_at DESC`.
2. THE API SHALL expose `GET /api/notes/:id` returning a single Note row.
3. WHEN `GET /api/notes/:id` is called with an `id` that does not exist, THE API SHALL respond with HTTP 404.
4. THE API SHALL expose `POST /api/notes` accepting a JSON body matching the Note schema (excluding `id`, `created_at`, `updated_at`).
5. WHEN `POST /api/notes` is called with valid data, THE API SHALL insert a Note row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 201.
6. THE API SHALL expose `PATCH /api/notes/:id` accepting a partial Note JSON body.
7. WHEN `PATCH /api/notes/:id` is called with valid data, THE API SHALL update the Note row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 200.
8. THE API SHALL expose `DELETE /api/notes/:id`.
9. WHEN `DELETE /api/notes/:id` is called, THE API SHALL delete the Note row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 204.

---

### Requirement 15: Reminders

**User Story:** As an Owner, I want to set reminders for events and receive WhatsApp alerts when they are due, so that I never miss registration deadlines or attendance.

#### Acceptance Criteria

1. THE API SHALL expose `POST /api/reminders` accepting `{ event_id, remind_at }` and inserting a Reminder row.
2. THE API SHALL expose `DELETE /api/reminders/:id` to remove a Reminder row.
3. THE Reminder_Worker SHALL run on an interval of `Config.reminderIntervalMs` milliseconds.
4. WHEN the Reminder_Worker fires, THE Reminder_Worker SHALL query all Reminder rows where `remind_at <= NOW()` and `sent_at IS NULL`.
5. WHEN a due Reminder's linked Event has `is_registered = false`, THE Reminder_Worker SHALL send a WhatsApp alert to the Owner's personal chat and set `sent_at` to the current timestamp.
6. WHEN a due Reminder's linked Event has `is_registered = true`, THE Reminder_Worker SHALL set `sent_at` to the current timestamp without sending a WhatsApp alert.

---

### Requirement 16: Natural-Language Commands

**User Story:** As an Owner, I want to send plain-English commands to my own WhatsApp chat prefixed with the bot name, so that I can manage events and notes without opening the PWA.

#### Acceptance Criteria

1. WHEN the Owner sends a self-chat message prefixed with BotName, THE Bot SHALL interpret the remainder of the message as an NL_Command using the Extractor with full application scope.
2. THE Bot SHALL support NL_Commands for the following operations: create Event, update Event, delete Event, create Note, update Note, delete Note, mark Event as registered, set Reminder, toggle group allowlist, and trigger a Recap.
3. WHEN an NL_Command maps unambiguously to a single operation, THE Bot SHALL execute the operation and confirm in the Owner's personal chat.
4. WHEN an NL_Command is ambiguous and maps to more than one possible operation, THE Bot SHALL insert a Pending_Prompt row with `type = 'ambiguous'` and reply in the Owner's personal chat with a numbered list of options.
5. WHEN the Owner replies with a valid number to an ambiguity prompt, THE Bot SHALL execute the selected operation and set `resolved_at` on the Pending_Prompt row.
6. WHILE a Pending_Prompt of type `ambiguous` has `resolved_at IS NULL`, THE System SHALL wait indefinitely for resolution via WhatsApp reply or PWA action without auto-resolving.

---

### Requirement 17: Recap Command

**User Story:** As an Owner, I want to request a summary of recent group messages, so that I can catch up on what happened in a group without scrolling through it manually.

#### Acceptance Criteria

1. WHEN an NL_Command matches the pattern `recap [last N hours | today | this week]`, THE Bot SHALL resolve the time window using `Config.timezone`.
2. WHEN the time window is resolved, THE Bot SHALL query `group_messages` for the originating group and time window, capped at 200 rows.
3. WHEN rows are found, THE Bot SHALL send the concatenated message bodies to the Extractor and request a plain-text summary from Gemini 1.5 Flash.
4. THE Bot SHALL send the generated summary as a reply in the chat where the recap command originated.
5. WHEN no rows are found for the requested window, THE Bot SHALL reply with a message indicating no messages were found in that period.

---

### Requirement 18: Flyer Upload via PWA

**User Story:** As an Owner, I want to upload a flyer image from the PWA to extract event details, so that I can capture events from files on my device without using WhatsApp.

#### Acceptance Criteria

1. THE API SHALL expose `POST /api/capture/flyer` accepting `multipart/form-data` with an image file field, processed via multer with memory storage.
2. WHEN `POST /api/capture/flyer` is called with a valid image, THE API SHALL base64-encode the image, pass it to the Extractor, and return the extracted event data as a preview without persisting any row.
3. WHEN `POST /api/capture/flyer` is called with an image the Extractor cannot parse, THE API SHALL respond with HTTP 422 and a descriptive error message.
4. THE API SHALL expose `POST /api/capture/flyer/confirm` accepting a JSON body with the confirmed (and optionally edited) event fields.
5. WHEN `POST /api/capture/flyer/confirm` is called with valid data, THE API SHALL insert an Event row, write an Audit_Log row with `actor = 'pwa'`, and respond with HTTP 201.
6. THE PWA SHALL present a preview card with editable fields after a successful `POST /api/capture/flyer` response before submitting to `confirm`.

---

### Requirement 19: Pending Prompts API

**User Story:** As an Owner, I want to view and resolve pending conflict and ambiguity prompts from the PWA, so that I can manage unresolved items without switching to WhatsApp.

#### Acceptance Criteria

1. THE API SHALL expose `GET /api/pending-prompts` returning all Pending_Prompt rows where `resolved_at IS NULL`.
2. THE API SHALL expose `POST /api/pending-prompts/:id/resolve` accepting `{ resolution: object }`.
3. WHEN `POST /api/pending-prompts/:id/resolve` is called with a valid resolution, THE API SHALL apply the resolution (update/create/ignore for conflicts; execute operation for ambiguities), set `resolved_at`, and write an Audit_Log row.
4. WHEN `POST /api/pending-prompts/:id/resolve` is called for a Pending_Prompt that is already resolved, THE API SHALL respond with HTTP 409.

---

### Requirement 20: Audit Logging

**User Story:** As an Owner, I want every data mutation to be recorded, so that I can trace what changed, when, and by whom.

#### Acceptance Criteria

1. WHEN any row is inserted, updated, or deleted in `events`, `notes`, `reminders`, `groups`, or `pending_prompts`, THE System SHALL insert a row into `audit_logs` using the shared `/server/db/audit.js` helper.
2. THE Audit_Log row SHALL include `table_name`, `operation` (one of `INSERT`, `UPDATE`, `DELETE`), `row_id`, `actor` (one of `'bot'` or `'pwa'`), `payload` (JSONB snapshot of changed data), and `created_at`.
3. THE System SHALL NOT modify or delete any existing Audit_Log row.

---

### Requirement 21: PWA — Home Tab

**User Story:** As an Owner, I want a unified feed of events and notes on the home screen, so that I can see all recent content in one place.

#### Acceptance Criteria

1. THE PWA SHALL display a Home tab showing Events and Notes in a unified reverse-chronological feed ordered by `created_at DESC`.
2. THE PWA SHALL float pinned Notes above the main feed on the Home tab.
3. WHEN unresolved Pending_Prompts exist, THE PWA SHALL render Pending_Prompt cards above the feed on the Home tab.
4. THE PWA SHALL display a floating action button (FAB) on the Home tab that opens a modal with a type selector for creating an Event or a Note.
5. WHEN an Event has `needs_registration = true`, THE PWA SHALL render a registration badge and a link to the `registration_url` alongside a warning indicator.

---

### Requirement 22: PWA — Calendar Tab

**User Story:** As an Owner, I want a monthly calendar view of events, so that I can see upcoming events by date.

#### Acceptance Criteria

1. THE PWA SHALL display a Calendar tab rendered as a CSS Grid month view.
2. THE PWA SHALL render a dot on each calendar day that has at least one Event with a non-null `date` falling on that day.
3. WHEN the Owner taps a day on the Calendar, THE PWA SHALL open a bottom sheet listing all Events for that day.
4. THE Calendar tab SHALL NOT provide a manual event-creation affordance.

---

### Requirement 23: PWA — Groups Tab

**User Story:** As an Owner, I want to view and toggle the allowlist status of all discovered groups, so that I can control which groups the bot monitors from the PWA.

#### Acceptance Criteria

1. THE PWA SHALL display a Groups tab listing all rows from `GET /api/groups`.
2. THE PWA SHALL render an allowlist toggle for each group row.
3. WHEN the Owner toggles a group's allowlist switch, THE PWA SHALL call `PATCH /api/groups/:id` with the new `is_allowlisted` value and update the UI on success.

---

### Requirement 24: PWA — Settings Tab

**User Story:** As an Owner, I want a settings screen that shows bot status and lets me switch visual preferences, so that I can monitor the system and personalise the UI.

#### Acceptance Criteria

1. THE PWA SHALL display a Settings tab with a bot status badge showing whether the Bot is connected or disconnected.
2. THE Settings tab SHALL display the Owner_JID.
3. THE Settings tab SHALL display the current `Config.scannerIntervalMs` value as a read-only label.
4. THE Settings tab SHALL display all Config values as read-only fields.
5. THE Settings tab SHALL provide a Relink button that calls `POST /api/settings/relink`.
6. THE Settings tab SHALL provide a toggle between dark and light mode that applies `data-theme="dark"` on the `<html>` element.
7. THE Settings tab SHALL provide an accent color swatch picker with 6 color options that stores the selected value in `localStorage`.

---

### Requirement 25: PWA — Neubrutalism Design System

**User Story:** As an Owner, I want the PWA to use the Neubrutalism design language, so that the app has a distinctive, readable visual style.

#### Acceptance Criteria

1. THE PWA SHALL apply `--border: 3px solid #000` in light mode and `3px solid #FFFDF5` in dark mode to all bordered elements.
2. THE PWA SHALL apply zero border-radius (`--radius: 0`) to all UI components.
3. THE PWA SHALL apply flat drop shadows with zero blur using the following tiers: `sm = 3px 3px 0 0`, `md = 5px 5px 0 0`, `lg = 8px 8px 0 0`, `xl = 12px 12px 0 0`.
4. THE PWA SHALL use the canonical Neubrutalism palette: off-white `#FFFDF5`, yellow `#FFD23F`, coral `#FF6B6B`, sky-blue `#74B9FF`, green `#88D498`, orange `#FFA552`, lavender `#B8A9FA`.
5. WHEN dark mode is active, THE PWA SHALL set background to `#111111`, surface to `#1e1e1e`, and primary text to `#FFFDF5`.
6. THE PWA SHALL apply the following fonts: Syne 800 for display text, Space Grotesk 700 for headings, Inter 400 for body text, and Space Mono for monospaced labels.
7. THE PWA SHALL load fonts from Google Fonts.
8. WHEN the Owner hovers over a Button, THE PWA SHALL translate the button by `(-2px, -2px)` and increase the shadow tier by one level.
9. WHEN the Owner activates (presses) a Button, THE PWA SHALL translate the button by `(3px, 3px)` and collapse the shadow.
10. WHEN the Owner hovers over a Card, THE PWA SHALL translate the card by `(-2px, -2px)` and increase the shadow tier by one level.
11. THE PWA SHALL be mobile-first and implement a responsive layout using Tailwind CSS v4.

---

### Requirement 26: PWA — Progressive Web App Capabilities

**User Story:** As an Owner, I want to install Whatslog on my phone as a PWA, so that it behaves like a native app with offline asset caching and home-screen installation.

#### Acceptance Criteria

1. THE PWA SHALL be configured with `vite-plugin-pwa` using `registerType: 'autoUpdate'`.
2. THE PWA web manifest SHALL declare `display: standalone` and `orientation: portrait`.
3. THE PWA SHALL include iOS-compatible `<meta>` tags in `index.html` for home-screen installation.
4. THE PWA SHALL configure Workbox with NetworkFirst strategy for all `/api/*` requests.
5. THE PWA SHALL precache all compiled static assets via Workbox.

---

### Requirement 27: Bot Reply Strategy

**User Story:** As an Owner, I want the bot to confirm actions in my personal chat and stay silent in group chats, so that the bot does not create noise in shared conversations.

#### Acceptance Criteria

1. WHEN the Bot performs an action triggered by an event in a group chat, THE Bot SHALL send confirmation exclusively to the Owner's personal chat.
2. WHEN the Bot performs an action triggered by a self-chat message, THE Bot SHALL reply in the Owner's personal chat.
3. THE Bot SHALL NOT send unsolicited messages into any group chat.
4. WHEN a Recap NL_Command originates from a group chat, THE Bot SHALL send the summary reply into that group chat as an exception to criterion 1.
