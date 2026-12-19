import { config as dotenvConfig } from 'dotenv'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

// Load .env from workspace root (one level above server/)
const __dirname = dirname(fileURLToPath(import.meta.url))
dotenvConfig({ path: resolve(__dirname, '../.env') })

import express from 'express'
import cookieParser from 'cookie-parser'
import path from 'path'

import config from './config.js'
import { runMigrations } from './db/migrations/runMigrations.js'
import { startScanner } from './workers/scanner.js'
import { startReminderWorker } from './workers/reminderWorker.js'
import { startBot } from './bot/index.js'

import authRouter from './routes/auth.js'
import eventsRouter from './routes/events.js'
import notesRouter from './routes/notes.js'
import groupsRouter from './routes/groups.js'
import remindersRouter from './routes/reminders.js'
import captureRouter from './routes/capture.js'
import pendingPromptsRouter from './routes/pendingPrompts.js'
import settingsRouter from './routes/settings.js'
import { authenticate } from './middleware/authenticate.js'

const PORT = process.env.PORT || 3000
const isProd = process.env.NODE_ENV === 'production'

async function main() {
  // 1. Apply database migrations
  await runMigrations()

  // 2. Start background scanner
  startScanner()

  // 3. Start reminder worker
  startReminderWorker()

  // 4. Start WhatsApp bot (non-blocking — pairing/QR can take minutes)
  startBot().catch((err) => {
    console.error('Bot startup error:', err.message)
  })

  // 5. Start Express HTTP server
  const app = express()

  app.use(express.json())
  app.use(cookieParser())

  // Public routes (no auth)
  app.use('/api/auth', authRouter)

  // Protected routes
  app.use('/api/events', authenticate, eventsRouter)
  app.use('/api/notes', authenticate, notesRouter)
  app.use('/api/groups', authenticate, groupsRouter)
  app.use('/api/reminders', authenticate, remindersRouter)
  app.use('/api/capture', authenticate, captureRouter)
  app.use('/api/pending-prompts', authenticate, pendingPromptsRouter)
  app.use('/api/settings', authenticate, settingsRouter)

  // Serve compiled PWA in production
  if (isProd) {
    const distPath = path.resolve(__dirname, '../client/dist')
    app.use(express.static(distPath))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'))
    })
  }

  // Global error handler
  app.use((err, _req, res, _next) => {
    console.error(err)
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' })
  })

  app.listen(PORT, () => {
    console.log(`Whatslog listening on :${PORT} (${isProd ? 'production' : 'development'})`)
    console.log(`Bot name: "${config.botName}" | Capture emoji: "${config.captureEmoji}"`)
  })
}

main().catch((err) => {
  console.error('Fatal startup error:', err)
  process.exit(1)
})
