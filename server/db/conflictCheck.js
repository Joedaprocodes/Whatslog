import pool from './pool.js'
import { writeAudit } from './audit.js'

/**
 * Insert an extracted event, handling potential duplicates.
 *
 * - If no existing event matches by title or source_message_id → INSERT and return { type: 'created', event }
 * - If a match is found → INSERT pending_prompt and return { type: 'conflict', prompt }
 *
 * @param {{ title, date, location, registration_url, description }} extracted
 * @param {number | null} sourceMessageId
 * @param {'bot' | 'pwa'} actor
 */
export async function upsertEventWithConflictCheck(extracted, sourceMessageId, actor) {
  const { title, date, location, registration_url, description } = extracted

  // Check for existing event matching by title or source message
  const { rows: matches } = await pool.query(
    `SELECT * FROM events
     WHERE title ILIKE $1
     ${sourceMessageId ? 'OR source_message_id = $2' : ''}
     LIMIT 1`,
    sourceMessageId ? [title, sourceMessageId] : [title]
  )

  if (matches.length > 0) {
    // Conflict — create a pending prompt
    const { rows: promptRows } = await pool.query(
      `INSERT INTO pending_prompts (type, payload)
       VALUES ('conflict', $1)
       RETURNING *`,
      [JSON.stringify({ existing: matches[0], incoming: extracted })]
    )
    const prompt = promptRows[0]
    await writeAudit({ tableName: 'pending_prompts', operation: 'INSERT', rowId: prompt.id, actor, payload: prompt })
    return { type: 'conflict', prompt }
  }

  // No conflict — insert the event
  const { rows: eventRows } = await pool.query(
    `INSERT INTO events (title, date, location, registration_url, description, source_message_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [title, date || null, location || null, registration_url || null, description || null, sourceMessageId || null]
  )
  const event = eventRows[0]
  await writeAudit({ tableName: 'events', operation: 'INSERT', rowId: event.id, actor, payload: event })
  return { type: 'created', event }
}
