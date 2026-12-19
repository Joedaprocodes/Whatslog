import { Router } from 'express'
import pool from '../db/pool.js'
import { writeAudit } from '../db/audit.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM pending_prompts WHERE resolved_at IS NULL ORDER BY created_at DESC'
    )
    res.json(rows)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/resolve', async (req, res, next) => {
  try {
    const { rows: existing } = await pool.query(
      'SELECT * FROM pending_prompts WHERE id = $1',
      [req.params.id]
    )
    if (existing.length === 0) return res.status(404).json({ error: 'Prompt not found' })
    if (existing[0].resolved_at !== null) return res.status(409).json({ error: 'Already resolved' })

    const prompt = existing[0]
    const { choice } = req.body

    if (prompt.type === 'conflict') {
      const { existing: existingEvent, incoming } = prompt.payload

      if (choice === 'update') {
        await pool.query(
          `UPDATE events SET title=$1, date=$2, location=$3, registration_url=$4, description=$5, updated_at=NOW()
           WHERE id=$6`,
          [incoming.title, incoming.date, incoming.location, incoming.registration_url, incoming.description, existingEvent.id]
        )
      } else if (choice === 'create') {
        await pool.query(
          `INSERT INTO events (title, date, location, registration_url, description)
           VALUES ($1, $2, $3, $4, $5)`,
          [incoming.title, incoming.date, incoming.location, incoming.registration_url, incoming.description]
        )
      }
      // 'ignore' — no mutation
    } else if (prompt.type === 'ambiguous') {
      // NL ambiguous resolution — operationIndex selects the candidate
      // The bot will re-execute; here we just mark resolved
    }

    const { rows } = await pool.query(
      `UPDATE pending_prompts SET resolved_at = NOW(), resolution = $1 WHERE id = $2 RETURNING *`,
      [JSON.stringify({ choice }), req.params.id]
    )

    await writeAudit({ tableName: 'pending_prompts', operation: 'UPDATE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.json(rows[0])
  } catch (err) {
    next(err)
  }
})

export default router
