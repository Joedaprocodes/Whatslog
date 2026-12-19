import { Router } from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import pool from '../db/pool.js'
import config from '../config.js'
import { getBotStatus, restartBot, getPairingCode } from '../bot/index.js'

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
      pairingCode: getPairingCode(),
      ownerJid,
    })
  } catch (err) {
    next(err)
  }
})

router.post('/relink', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || ''
    const token = authHeader.replace('Bearer ', '').trim()
    if (!token || token !== process.env.PAIRING_TOKEN) {
      return res.status(401).json({ error: 'Invalid pairing token' })
    }

    // Clear auth state so a new QR is generated on restart
    const authStatePath = path.resolve(__dirname, '../../auth_state')
    try {
      await fs.rm(authStatePath, { recursive: true, force: true })
    } catch {
      // Directory may not exist — that's fine
    }

    // Clear owner record
    await pool.query('DELETE FROM owner')

    // Restart bot (triggers new QR to terminal)
    await restartBot()

    res.json({ ok: true, message: 'Auth state cleared. Scan the new QR in the terminal.' })
  } catch (err) {
    next(err)
  }
})

export default router
