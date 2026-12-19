import { Router } from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import pool from '../db/pool.js'
import config from '../config.js'
import { getBotStatus, restartBot, clearPairingCode, getPairingState, requestFreshPairingCode } from '../bot/index.js'

const router = Router()
const __dirname = path.dirname(fileURLToPath(import.meta.url))

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT wa_jid FROM owner LIMIT 1')
    const ownerJid = rows[0]?.wa_jid || null

    res.json({
      botName: config.botName,
      captureEmoji: config.captureEmoji,
      scannerIntervalMs: config.scannerIntervalMs,
      reminderIntervalMs: config.reminderIntervalMs,
      maxScanBatchSize: config.maxScanBatchSize,
      timezone: config.timezone,
      botStatus: getBotStatus(),
      pairing: getPairingState(),
      ownerJid,
    })
  } catch (err) {
    next(err)
  }
})

router.post('/relink', async (req, res, next) => {
  try {
    clearPairingCode()

    // Clear auth state so a fresh pairing code is issued on restart
    const authStatePath = path.resolve(__dirname, '../../auth_state')
    try {
      await fs.rm(authStatePath, { recursive: true, force: true })
    } catch {
      // Directory may not exist — that's fine
    }

    // Clear owner record
    await pool.query('DELETE FROM owner')

    await restartBot()

    res.json({ ok: true, pairing: getPairingState(), message: 'Session cleared — a fresh pairing code will appear in Bot Status.' })
  } catch (err) {
    next(err)
  }
})

router.post('/pairing-code', async (req, res, next) => {
  try {
    res.json(await requestFreshPairingCode())
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message })
    next(err)
  }
})

export default router
