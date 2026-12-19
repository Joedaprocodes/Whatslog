# Implementation Plan: Whatslog

## Overview

Implement Whatslog as a single Render Web Service: an npm workspace monorepo containing a Node.js/Express backend, a Vite/React PWA, and a shared constants package. The build sequence follows the layered architecture — project scaffold → database → auth → bot → workers → API routes → PWA shell → feature tabs → PWA capabilities — so each step compiles and runs on top of a verified foundation.

## Tasks

- [x] 1. Scaffold monorepo and shared package
  - Create `package.json` at repo root with `"workspaces": ["client","server","shared"]`, `"type":"module"`, and scripts `build`, `dev`, `start`
  - Create `shared/package.json` with `"name":"shared"`, `"type":"module"`, no runtime dependencies
  - Create `shared/src/constants.js` exporting `EVENT_SCHEMA_FIELDS`, `NOTE_SCHEMA_FIELDS`, `AUDIT_OPERATIONS`, `AUDIT_ACTORS`, `PENDING_PROMPT_TYPES`
  - Create `render.yaml` at repo root defining a single Render Web Service with build command `npm run build`, start command `node server/index.js`, and all required env vars
  - _Requirements: 1.1, 1.2, 1.5_

- [x] 2. Set up server package skeleton and config
  - Create `server/package.json` with `"type":"module"` and dependencies: `express`, `pg`, `baileys`, `@google/generative-ai`, `jsonwebtoken`, `cookie-parser`, `multer`, `uuid`, `concurrently`
  - Create `server/config.js` exporting the frozen Config object with all defaults (`botName`, `captureEmoji`, `scannerIntervalMs`, `reminderIntervalMs`, `maxScanBatchSize`, `timezone`)
  - Create `server/index.js` as the entry point with startup sequence stubs (migrations → workers → bot → express listen)
  - _Requirements: 1.1, 1.2, 2.1–2.9_

- [x] 3. Implement database pool and migration runner
  - Create `server/db/pool.js` exporting a single `pg.Pool` instance using `DATABASE_URL`
  - Create `server/db/migrations/runMigrations.js` implementing the `runMigrations()` function in ≤ 30 lines: creates `schema_migrations`, reads `/server/db/migrations/*.sql` in ascending numeric order, skips applied files, applies unapplied files each in their own transaction, inserts filenames on success
  - Create `server/db/migrations/001_initial.sql` with `CREATE TABLE IF NOT EXISTS` statements for all nine tables: `owner`, `groups`, `group_messages`, `events`, `notes`, `reminders`, `pending_prompts`, `audit_logs`, `sessions`
  - Wire `runMigrations()` as the first call in `server/index.js` startup
  - _Requirements: 3.1–3.8_

  - [ ]* 3.1 Write property test for migration runner idempotence
    - **Property 10: Migration runner applies each file exactly once**
    - **Validates: Requirements 3.4, 3.5**
    - Use fast-check to generate sets of migration filenames; assert that running `runMigrations()` twice on the same mock DB state produces identical `schema_migrations` rows
    - Tag: `// Feature: whatslog, Property 10: Migration runner applies each file exactly once`

- [x] 4. Implement audit helper
  - Create `server/db/audit.js` exporting `writeAudit({ client, tableName, operation, rowId, actor, payload })`
  - The helper must accept both a `pg.PoolClient` and the pool itself for auto-client usage
  - _Requirements: 20.1, 20.2, 20.3_

- [x] 5. Implement authentication — API routes and middleware
  - Create `server/middleware/authenticate.js` that reads the JWT from the `token` HttpOnly cookie, verifies signature and expiry, queries `sessions` for a non-revoked, non-expired row, and attaches the payload to `req.session`; returns 401 on any failure
  - Create `server/routes/auth.js` implementing:
    - `POST /api/auth/login`: compare password via `crypto.timingSafeEqual`, generate JWT with `jti` (uuid), insert `sessions` row, set HttpOnly cookie
    - `GET /api/auth/me`: return session payload (requires auth)
    - `POST /api/auth/logout`: clear cookie, revoke session row (requires auth)
  - Register auth routes in `server/index.js` before the authenticate middleware; apply authenticate to all other routes
  - _Requirements: 4.1–4.8_

- [x] 6. Implement Events and Notes API routes
  - Create `server/routes/events.js` implementing `GET /api/events`, `GET /api/events/:id`, `POST /api/events`, `PATCH /api/events/:id`, `DELETE /api/events/:id`
    - `GET /api/events` returns all rows `ORDER BY created_at DESC`; computes `needs_registration` on each row
    - `GET /api/events/:id` returns 404 when missing
    - `POST`, `PATCH`, `DELETE` write Audit_Log with `actor = 'pwa'`
  - Create `server/routes/notes.js` implementing `GET /api/notes`, `GET /api/notes/:id`, `POST /api/notes`, `PATCH /api/notes/:id`, `DELETE /api/notes/:id`
    - `GET /api/notes` returns rows `ORDER BY pinned DESC, created_at DESC`
    - `GET /api/notes/:id` returns 404 when missing
    - `POST`, `PATCH`, `DELETE` write Audit_Log with `actor = 'pwa'`
  - Register both route files in `server/index.js`
  - _Requirements: 13.1–13.10, 14.1–14.9_

  - [ ]* 6.1 Write property test for needs_registration flag derivation
    - **Property 8: needs_registration flag derivation**
    - **Validates: Requirements 13.10**
    - Use fast-check to generate Event row shapes with arbitrary `registration_url` (string or null) and `is_registered` (boolean); assert `needs_registration === (registration_url !== null && !is_registered)`
    - Tag: `// Feature: whatslog, Property 8: needs_registration flag derivation`

  - [ ]* 6.2 Write property test for notes ordering invariant
    - **Property 7: Notes ordering invariant**
    - **Validates: Requirements 14.1**
    - Use fast-check to generate arrays of Note rows with random `pinned` and `created_at` values; assert that the sorted result places all pinned notes before unpinned, and within each group notes are ordered `created_at DESC`
    - Tag: `// Feature: whatslog, Property 7: Notes ordering invariant`

- [x] 7. Implement Groups, Reminders, Capture, Pending Prompts, and Settings API routes
  - Create `server/routes/groups.js`: `GET /api/groups`, `PATCH /api/groups/:id` (toggles `is_allowlisted`, writes audit log)
  - Create `server/routes/reminders.js`: `POST /api/reminders`, `DELETE /api/reminders/:id`
  - Create `server/routes/capture.js`: `POST /api/capture/flyer` (multer memoryStorage → base64 → Extractor → preview, 422 on null), `POST /api/capture/flyer/confirm` (insert Event, write audit log, 201)
  - Create `server/routes/pendingPrompts.js`: `GET /api/pending-prompts` (unresolved only), `POST /api/pending-prompts/:id/resolve` (conflict and ambiguous resolution logic, 409 if already resolved, write audit log)
  - Create `server/routes/settings.js`: `POST /api/settings/relink` (validate `PAIRING_TOKEN` via `Authorization` header, clear auth_state dir + owner table)
  - Register all route files in `server/index.js`; add global error middleware after routes
  - _Requirements: 6.3–6.5, 15.1–15.2, 18.1–18.6, 19.1–19.4, 5.4–5.6_

  - [ ]* 7.1 Write property test for Pending_Prompt resolved_at idempotence guard
    - **Property 9: Pending_Prompt resolved_at idempotence guard**
    - **Validates: Requirements 19.4**
    - Use fast-check with a mock DB to assert that calling the resolve handler on an already-resolved prompt always returns HTTP 409 and never mutates `resolved_at` a second time
    - Tag: `// Feature: whatslog, Property 9: Pending_Prompt resolved_at idempotence guard`

- [ ] 8. Checkpoint — Ensure all server tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Implement Gemini Extractor
  - Create `server/extractor/index.js` exporting `extract(input)` and `extractNLCommand(body, context)`
  - `extract({ type: 'text', body })` calls Gemini 1.5 Flash with the text prompt template; returns parsed object or `null`
  - `extract({ type: 'image', base64, mimeType })` calls Gemini with an `inlineData` part; returns parsed object or `null`
  - `extractNLCommand(body, context)` calls Gemini with application-scope context; returns `{ operation, params }` or `{ operation: 'ambiguous', candidates }` for ambiguous commands
  - Neither function ever fabricates a date; `null` is returned when Gemini output cannot be parsed into the expected schema
  - _Requirements: 12.1–12.5_

  - [ ]* 9.1 Write property test: Extractor returns null or complete schema
    - **Property 3: Extractor returns null or complete schema**
    - **Validates: Requirements 12.2, 12.3, 12.4**
    - Use fast-check to generate arbitrary string inputs; mock `@google/generative-ai` to return various valid and invalid JSON strings; assert that `extract()` returns either `null` or an object with exactly the keys `{ title, date, location, registration_url, description }`
    - Tag: `// Feature: whatslog, Property 3: Extractor returns null or complete schema`

  - [ ]* 9.2 Write property test: Extractor never fabricates a date
    - **Property 4: Extractor never fabricates a date**
    - **Validates: Requirements 12.5**
    - Use fast-check to generate inputs that contain no recognisable date string; mock Gemini to return a date-free JSON; assert the returned `date` field is `null`
    - Tag: `// Feature: whatslog, Property 4: Extractor never fabricates a date`

- [x] 10. Implement conflict and duplicate handling helper
  - Create `server/db/conflictCheck.js` exporting `upsertEventWithConflictCheck(extracted, sourceMessageId, actor)`:
    - Checks for existing Event with matching `title` or `source_message_id`
    - On no match: inserts Event row, writes audit log
    - On match: inserts Pending_Prompt with `type = 'conflict'`, writes audit log, returns the prompt row
  - _Requirements: 11.1_

  - [ ]* 10.1 Write property test: Conflict creates Pending_Prompt, not duplicate Event
    - **Property 5: Conflict creates Pending_Prompt, not duplicate Event**
    - **Validates: Requirements 11.1**
    - Use fast-check to generate pairs of events with the same `title`; use a mock pool to assert that `upsertEventWithConflictCheck` inserts a `pending_prompts` row and does NOT insert a second `events` row on a title collision
    - Tag: `// Feature: whatslog, Property 5: Conflict creates Pending_Prompt, not duplicate Event`

  - [ ]* 10.2 Write property test: Audit log written for every events/notes/groups mutation
    - **Property 6: Audit log written for every events/notes/groups mutation**
    - **Validates: Requirements 20.1, 20.2**
    - Use fast-check to generate mutation operations (INSERT/UPDATE/DELETE) on `events`, `notes`, `groups`; assert that each call to `writeAudit` produces exactly one `audit_logs` row with matching `table_name`, `operation`, `row_id`, and `actor`
    - Tag: `// Feature: whatslog, Property 6: Audit log written for every events/notes/groups mutation`

- [x] 11. Implement Scanner worker
  - Create `server/workers/scanner.js` exporting `startScanner()` and `stopScanner()`
  - Implement `runScannerCycle()` with the full claim-process-mark flow:
    - Count check with early exit
    - `BEGIN; SELECT … FOR UPDATE SKIP LOCKED LIMIT maxScanBatchSize; UPDATE claimed_at = NOW(); COMMIT`
    - For each claimed row: call `extract({ type: 'text', body })` → `upsertEventWithConflictCheck` or skip; set `processed_at` regardless of extraction result
    - Catch/ROLLBACK/finally client.release()
  - Wire `startScanner()` as the second call in `server/index.js` startup
  - _Requirements: 10.1–10.7_

  - [ ]* 11.1 Write property test: Scanner claimed_at set before processing
    - **Property 1: Scanner claimed_at set before processing**
    - **Validates: Requirements 10.5**
    - Use fast-check to generate batches of unprocessed `group_messages` rows; use a mock pool to intercept queries; assert that `claimed_at IS NOT NULL` is set on claimed rows in a step prior to any `processed_at` update
    - Tag: `// Feature: whatslog, Property 1: Scanner claimed_at set before processing`

  - [ ]* 11.2 Write property test: Scanner marks processed_at regardless of extraction result
    - **Property 2: Scanner marks processed_at regardless of extraction result**
    - **Validates: Requirements 10.6, 10.7**
    - Use fast-check to generate claimed rows and alternate Extractor return values (non-null result vs. null); assert that `processed_at` is set on every row regardless of Extractor outcome
    - Tag: `// Feature: whatslog, Property 2: Scanner marks processed_at regardless of extraction result`

- [ ] 12. Implement Reminder worker
  - Create `server/workers/reminderWorker.js` exporting `startReminderWorker()` and `stopReminderWorker()`
  - Implement `runReminderCycle()`: query due reminders joined with events; for each row call `sendMessage` only when `is_registered = false`; set `sent_at = NOW()` on every due row regardless
  - Implement `buildReminderMessage(r)` producing the formatted alert string
  - Wire `startReminderWorker()` as the third call in `server/index.js` startup
  - _Requirements: 15.3–15.6_

- [ ] 13. Implement Baileys bot
  - Create `server/bot/index.js` exporting `startBot()`, `sendMessage(jid, text)`, and `getOwnerJid()`
  - Implement `startBot()`: initialise Baileys with `useMultiFileAuthState('./auth_state')`, register `messages.upsert` and `connection.update` handlers
  - `connection.update` handler: bind Owner_JID to `owner` table on first successful connect; implement exponential back-off reconnect
  - `messages.upsert` handler: route to `handleGroupMessage` (upsert group row, insert `group_messages` for allowlisted groups, detect CaptureEmoji reaction), `handleSelfChatMessage` (NL command if BotName prefix; image extraction if plain image), `handleReaction` (CaptureEmoji on group message)
  - Implement NL command dispatch routing all operations from Requirement 16.2
  - Implement numeric reply handling for Pending_Prompt resolution (conflict and ambiguous types)
  - Implement `runRecap(params)` per the Recap Flow design
  - Wire `startBot()` as the fourth call in `server/index.js` startup
  - _Requirements: 5.1–5.3, 6.1–6.2, 6.6, 7.1–7.3, 8.1–8.4, 9.1–9.3, 11.2–11.7, 16.1–16.6, 17.1–17.5, 27.1–27.4_

- [ ] 14. Checkpoint — Ensure all server tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 15. Set up client package and Vite/React scaffold
  - Create `client/package.json` with `"type":"module"` and dependencies: `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `vite-plugin-pwa`
  - Create `client/vite.config.js` configuring React plugin, VitePWA with `registerType: 'autoUpdate'` and Workbox NetworkFirst for `/api/*`, and dev-server proxy for `/api` to `http://localhost:3000`
  - Create `client/index.html` with Google Fonts link tags (Syne 800, Space Grotesk 700, Inter 400, Space Mono) and iOS PWA meta tags
  - Create `client/src/main.jsx` mounting `<App />` into `#root`
  - _Requirements: 1.3, 1.4, 26.1–26.5_

- [ ] 16. Implement design system (Tailwind v4 CSS tokens and shared UI primitives)
  - Create `client/src/styles/globals.css` with Tailwind v4 `@import "tailwindcss"` and `@theme` block defining all Neubrutalism tokens: color palette, shadow tiers (sm/md/lg/xl), `--radius: 0`, border widths, and light/dark mode CSS custom properties
  - Create `client/src/components/Button.jsx` with Neubrutalism shadow, hover `-translate + shadow upgrade`, active `+translate + shadow collapse`
  - Create `client/src/components/Card.jsx` with Neubrutalism border and shadow; hover upgrade
  - Create `client/src/components/Badge.jsx`, `Modal.jsx`, `BottomSheet.jsx`, `Toggle.jsx`, `FAB.jsx`, `Spinner.jsx`, `Toast.jsx`
  - _Requirements: 25.1–25.11_

- [ ] 17. Implement API client layer
  - Create `client/src/api/client.js` as the base fetch wrapper; intercepts 401 responses and redirects to login
  - Create `client/src/api/auth.js` (`login`, `me`, `logout`)
  - Create `client/src/api/events.js` (`getEvents`, `getEvent`, `createEvent`, `updateEvent`, `deleteEvent`)
  - Create `client/src/api/notes.js` (`getNotes`, `getNote`, `createNote`, `updateNote`, `deleteNote`)
  - Create `client/src/api/groups.js` (`getGroups`, `updateGroup`)
  - Create `client/src/api/reminders.js` (`createReminder`, `deleteReminder`)
  - Create `client/src/api/capture.js` (`uploadFlyer`, `confirmFlyer`)
  - Create `client/src/api/pendingPrompts.js` (`getPendingPrompts`, `resolvePrompt`)
  - Create `client/src/api/settings.js` (`relink`)
  - _Requirements: 4.4–4.6, 13.1, 14.1_

- [ ] 18. Implement App shell with auth gate, layout, and routing
  - Create `client/src/App.jsx` wrapping the app in `QueryClientProvider` and `AuthProvider`
  - Implement `AuthProvider` / `AuthGate`: calls `/api/auth/me` on mount; renders `LoginScreen` on 401
  - Create `client/src/features/auth/LoginScreen.jsx` with password input and submit
  - Create `client/src/components/Layout.jsx` with `TopBar` and `TabBar` (four tabs: Home, Calendar, Groups, Settings)
  - Configure React Router v6 nested routes for all four tabs
  - Implement theme initialisation: read `localStorage` on mount, apply `data-theme` attribute and `--color-accent` CSS variable to `document.documentElement`
  - _Requirements: 4.4–4.6, 24.6, 24.7_

- [ ] 19. Implement Home tab
  - Create `client/src/features/home/HomeTab.jsx` orchestrating feed, pending prompt list, and FAB
  - Create `FeedItem.jsx` rendering `EventCard` or `NoteCard` polymorphically based on item type
  - Create `EventCard.jsx` displaying event details; show registration badge and `registration_url` link when `needs_registration = true`
  - Create `NoteCard.jsx` displaying note details with pin indicator
  - Create `PendingPromptCard.jsx` with conflict/ambiguity resolution UI calling `resolvePrompt`
  - Create `CreateModal.jsx` with type selector opening either `EventForm` or `NoteForm`; submit calls `createEvent` / `createNote` and invalidates relevant TanStack Query keys
  - Pinned notes must float above the main feed; pending prompt cards render above both
  - _Requirements: 21.1–21.5_

- [ ] 20. Implement Calendar tab
  - Create `client/src/features/calendar/CalendarTab.jsx` rendering the month view
  - Create `CalendarGrid.jsx` using CSS Grid (7 columns) with `border: var(--border-width) solid var(--border-color)`; each day cell shows an accent dot when it has ≥ 1 event with a non-null `date` on that day
  - Create `DaySheet.jsx` as a `BottomSheet` listing all events for the tapped day
  - Calendar must NOT include an event-creation affordance
  - _Requirements: 22.1–22.4_

- [ ] 21. Implement Groups tab
  - Create `client/src/features/groups/GroupsTab.jsx` fetching from `getGroups` and rendering a list of `GroupRow` components
  - Create `GroupRow.jsx` displaying group name and an allowlist `Toggle`; on toggle call `updateGroup` and invalidate the groups query
  - _Requirements: 23.1–23.3_

- [ ] 22. Implement Settings tab
  - Create `client/src/features/settings/SettingsTab.jsx`
  - Create `BotStatusBadge.jsx` showing connected/disconnected status fetched from server state
  - Display Owner_JID and all Config values as read-only fields
  - Create `ThemeToggle.jsx` applying `data-theme="dark"` / `"light"` to `<html>`
  - Create `AccentPicker.jsx` with 6 color swatches (yellow, coral, sky, green, orange, lavender); persist selection to `localStorage` and apply `--color-accent`
  - Add Relink button calling `settings.relink()`
  - _Requirements: 24.1–24.7_

- [ ] 23. Implement Flyer Upload capture flow
  - Create `client/src/features/capture/FlyerUpload.jsx` with drag-drop / file input, preview card; calls `uploadFlyer` on submit
  - Create `EventPreviewCard.jsx` with editable fields pre-populated from the `uploadFlyer` response; calls `confirmFlyer` on confirm
  - Integrate flyer upload entry point into the `CreateModal` type selector
  - _Requirements: 18.1–18.6_

- [ ] 24. Checkpoint — Ensure all client tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 25. Wire static file serving in production and finalize server entry point
  - Add production static-file serving in `server/index.js`: serve `../client/dist` via `express.static`; add `app.get('*', …)` catch-all after all `/api/*` routes
  - Verify startup sequence: `runMigrations` → `startScanner` → `startReminderWorker` → `startBot` → `app.listen`
  - Ensure process exits on migration or bot fatal errors (so Render can restart)
  - _Requirements: 1.3, 1.5_

- [ ] 26. Set up Vitest and fast-check test infrastructure
  - Add Vitest to `server/package.json` devDependencies and configure `vitest.config.js` for server
  - Add Vitest + React Testing Library + fast-check to `client/package.json` devDependencies and configure `vitest.config.js` for client
  - Create test helper utilities: mock `pg.Pool`/`pg.PoolClient`, mock `@google/generative-ai` module
  - _Requirements: (testing infrastructure supporting all property tests)_

- [ ] 27. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- The design document has a Correctness Properties section with 10 properties; property tests are included as optional sub-tasks under the relevant implementation tasks
- Property tests use [fast-check](https://github.com/dubzzz/fast-check) with a minimum of 100 iterations per property
- Test files must include the tag comment `// Feature: whatslog, Property N: <property_text>` for each property test
- Checkpoints ensure incremental validation at the server completion boundary, client completion boundary, and final integration point
- All bot reply logic must stay out of group chats (confirmed messages go to Owner personal chat only, with the Recap exception)
- The Scanner uses `SELECT … FOR UPDATE SKIP LOCKED` to allow safe parallel execution if multiple workers are ever deployed

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["4"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1", "6.2"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9.1", "9.2"] },
    { "id": 9, "tasks": ["10.1", "10.2"] },
    { "id": 10, "tasks": ["11.1", "11.2", "12"] },
    { "id": 11, "tasks": ["13"] },
    { "id": 12, "tasks": ["14"] },
    { "id": 13, "tasks": ["15", "26"] },
    { "id": 14, "tasks": ["16"] },
    { "id": 15, "tasks": ["17"] },
    { "id": 16, "tasks": ["18"] },
    { "id": 17, "tasks": ["19"] },
    { "id": 18, "tasks": ["20", "21", "22", "23"] },
    { "id": 19, "tasks": ["24"] },
    { "id": 20, "tasks": ["25"] },
    { "id": 21, "tasks": ["27"] }
  ]
}
```
