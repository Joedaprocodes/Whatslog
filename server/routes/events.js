import { Router } from 'express'
import pool from '../db/pool.js'
import { writeAudit } from '../db/audit.js'

const router = Router()

function computeNeedsRegistration(row) {
  return row.registration_url !== null && !row.is_registered
}

function formatEvent(row) {
  return { ...row, needs_registration: computeNeedsRegistration(row) }
}

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM events ORDER BY created_at DESC'
    )
    res.json(rows.map(formatEvent))
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM events WHERE id = $1', [req.params.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Event not found' })
    res.json(formatEvent(rows[0]))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req, res, next) => {
  const { title, date, location, registration_url, description } = req.body
  if (!title) return res.status(400).json({ error: 'title is required' })
  try {
    const { rows } = await pool.query(
      `INSERT INTO events (title, date, location, registration_url, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [title, date || null, location || null, registration_url || null, description || null]
    )
    const event = rows[0]
    await writeAudit({ tableName: 'events', operation: 'INSERT', rowId: event.id, actor: 'pwa', payload: event })
    res.status(201).json(formatEvent(event))
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const { rows: existing } = await pool.query('SELECT * FROM events WHERE id = $1', [req.params.id])
    if (existing.length === 0) return res.status(404).json({ error: 'Event not found' })

    const current = existing[0]
    const updated = {
      title:            req.body.title            ?? current.title,
      date:             req.body.date             ?? current.date,
      location:         req.body.location         ?? current.location,
      registration_url: req.body.registration_url ?? current.registration_url,
      description:      req.body.description      ?? current.description,
      is_registered:    req.body.is_registered    ?? current.is_registered,
    }

    const { rows } = await pool.query(
      `UPDATE events
       SET title = $1, date = $2, location = $3, registration_url = $4,
           description = $5, is_registered = $6, updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [updated.title, updated.date, updated.location, updated.registration_url,
       updated.description, updated.is_registered, req.params.id]
    )
    await writeAudit({ tableName: 'events', operation: 'UPDATE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.json(formatEvent(rows[0]))
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('DELETE FROM events WHERE id = $1 RETURNING *', [req.params.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Event not found' })
    await writeAudit({ tableName: 'events', operation: 'DELETE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

export default router
