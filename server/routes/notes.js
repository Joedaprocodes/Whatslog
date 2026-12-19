import { Router } from 'express'
import pool from '../db/pool.js'
import { writeAudit } from '../db/audit.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM notes ORDER BY pinned DESC, created_at DESC'
    )
    res.json(rows)
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM notes WHERE id = $1', [req.params.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Note not found' })
    res.json(rows[0])
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req, res, next) => {
  const { title, body, tags, pinned, linked_event_id } = req.body
  try {
    const { rows } = await pool.query(
      `INSERT INTO notes (title, body, tags, pinned, linked_event_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [title || null, body || null, tags || [], pinned || false, linked_event_id || null]
    )
    const note = rows[0]
    await writeAudit({ tableName: 'notes', operation: 'INSERT', rowId: note.id, actor: 'pwa', payload: note })
    res.status(201).json(note)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const { rows: existing } = await pool.query('SELECT * FROM notes WHERE id = $1', [req.params.id])
    if (existing.length === 0) return res.status(404).json({ error: 'Note not found' })

    const current = existing[0]
    const updated = {
      title:           req.body.title           ?? current.title,
      body:            req.body.body            ?? current.body,
      tags:            req.body.tags            ?? current.tags,
      pinned:          req.body.pinned          ?? current.pinned,
      linked_event_id: req.body.linked_event_id ?? current.linked_event_id,
    }

    const { rows } = await pool.query(
      `UPDATE notes
       SET title = $1, body = $2, tags = $3, pinned = $4, linked_event_id = $5, updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [updated.title, updated.body, updated.tags, updated.pinned, updated.linked_event_id, req.params.id]
    )
    await writeAudit({ tableName: 'notes', operation: 'UPDATE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.json(rows[0])
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('DELETE FROM notes WHERE id = $1 RETURNING *', [req.params.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Note not found' })
    await writeAudit({ tableName: 'notes', operation: 'DELETE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

export default router
