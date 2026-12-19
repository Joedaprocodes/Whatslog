import { Router } from 'express'
import pool from '../db/pool.js'

const router = Router()

router.post('/', async (req, res, next) => {
  const { event_id, remind_at } = req.body
  if (!event_id || !remind_at) return res.status(400).json({ error: 'event_id and remind_at required' })
  try {
    const { rows } = await pool.query(
      'INSERT INTO reminders (event_id, remind_at) VALUES ($1, $2) RETURNING *',
      [event_id, remind_at]
    )
    res.status(201).json(rows[0])
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM reminders WHERE id = $1', [req.params.id])
    if (rowCount === 0) return res.status(404).json({ error: 'Reminder not found' })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

export default router
