import { Router } from 'express'
import pool from '../db/pool.js'
import { writeAudit } from '../db/audit.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM groups ORDER BY name ASC')
    res.json(rows)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const { rows: existing } = await pool.query('SELECT * FROM groups WHERE id = $1', [req.params.id])
    if (existing.length === 0) return res.status(404).json({ error: 'Group not found' })

    const { rows } = await pool.query(
      `UPDATE groups SET is_allowlisted = NOT is_allowlisted, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [req.params.id]
    )
    await writeAudit({ tableName: 'groups', operation: 'UPDATE', rowId: rows[0].id, actor: 'pwa', payload: rows[0] })
    res.json(rows[0])
  } catch (err) {
    next(err)
  }
})

export default router
