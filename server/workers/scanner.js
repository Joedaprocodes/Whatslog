import pool from '../db/pool.js'
import config from '../config.js'
import { extract } from '../extractor/index.js'
import { upsertEventWithConflictCheck } from '../db/conflictCheck.js'
import { sendMessage, getOwnerJid } from '../bot/index.js'

let scannerTimer = null

export function startScanner() {
  scannerTimer = setInterval(runScannerCycle, config.scannerIntervalMs)
  console.log(`Scanner started (interval: ${config.scannerIntervalMs}ms)`)
}

export function stopScanner() {
  if (scannerTimer) {
    clearInterval(scannerTimer)
    scannerTimer = null
  }
}

export async function runScannerCycle() {
  try {
    // Early-exit check — no Gemini call if nothing to process
    const { rows: countRows } = await pool.query(
      `SELECT COUNT(*)::int AS count FROM group_messages
       WHERE processed_at IS NULL AND claimed_at IS NULL`
    )
    if (countRows[0].count === 0) return

    // Claim a batch inside a transaction
    const client = await pool.connect()
    let claimedRows = []
    try {
      await client.query('BEGIN')
      const { rows } = await client.query(
        `SELECT id, body, group_id FROM group_messages
         WHERE processed_at IS NULL AND claimed_at IS NULL
         FOR UPDATE SKIP LOCKED
         LIMIT $1`,
        [config.maxScanBatchSize]
      )
      claimedRows = rows
      if (claimedRows.length === 0) {
        await client.query('ROLLBACK')
        return
      }
      const ids = claimedRows.map((r) => r.id)
      await client.query(
        `UPDATE group_messages SET claimed_at = NOW() WHERE id = ANY($1)`,
        [ids]
      )
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    // Process each claimed row outside the transaction
    for (const row of claimedRows) {
      try {
        if (row.body && row.body.trim().length > 10) {
          const result = await extract({ type: 'text', body: row.body })
          if (result && result.title) {
            const outcome = await upsertEventWithConflictCheck(result, row.id, 'bot')
            if (outcome.type === 'conflict') {
              const ownerJid = getOwnerJid()
              if (ownerJid) {
                const { existing, incoming } = outcome.prompt.payload
                await sendMessage(
                  ownerJid,
                  `⚠️ Possible duplicate event detected.\n\nExisting: "${existing.title}"${existing.date ? ` on ${new Date(existing.date).toLocaleDateString()}` : ''}\nIncoming: "${incoming.title}"${incoming.date ? ` on ${new Date(incoming.date).toLocaleDateString()}` : ''}\n\nReply with:\n1. Update existing\n2. Create new\n3. Ignore`
                )
              }
            }
          }
        }
      } catch (err) {
        console.error(`Scanner: error processing message ${row.id}:`, err.message)
      } finally {
        // Always mark processed, even on failure
        await pool.query(
          `UPDATE group_messages SET processed_at = NOW() WHERE id = $1`,
          [row.id]
        )
      }
    }
  } catch (err) {
    console.error('Scanner cycle error:', err.message)
  }
}
