import { Router } from 'express'
import multer from 'multer'
import pool from '../db/pool.js'
import { extract } from '../extractor/index.js'
import { upsertEventWithConflictCheck } from '../db/conflictCheck.js'

const router = Router()
const upload = multer({ storage: multer.memoryStorage() })

router.post('/flyer', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'image file required' })

    const base64 = req.file.buffer.toString('base64')
    const mimeType = req.file.mimetype

    const result = await extract({ type: 'image', base64, mimeType })
    if (!result) return res.status(422).json({ error: 'Could not extract event from image' })

    res.json(result)
  } catch (err) {
    next(err)
  }
})

router.post('/flyer/confirm', async (req, res, next) => {
  try {
    const { title, date, location, registration_url, description } = req.body
    if (!title) return res.status(400).json({ error: 'title is required' })

    const result = await upsertEventWithConflictCheck(
      { title, date: date || null, location: location || null, registration_url: registration_url || null, description: description || null },
      null,
      'pwa'
    )

    if (result.type === 'conflict') {
      return res.status(200).json({ conflict: true, prompt: result.prompt })
    }

    res.status(201).json(result.event)
  } catch (err) {
    next(err)
  }
})

export default router
