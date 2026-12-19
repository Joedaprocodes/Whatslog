import pool from './pool.js'

/**
 * Write an audit log entry.
 *
 * @param {object} opts
 * @param {import('pg').PoolClient | null} opts.client  - Existing pool client, or null to auto-acquire
 * @param {string}  opts.tableName  - Table being mutated ('events', 'notes', 'groups', …)
 * @param {string}  opts.operation  - 'INSERT' | 'UPDATE' | 'DELETE'
 * @param {number}  opts.rowId      - Primary key of the mutated row
 * @param {string}  opts.actor      - 'bot' | 'pwa'
 * @param {object}  opts.payload    - Snapshot of the row or relevant fields
 */
export async function writeAudit({ client, tableName, operation, rowId, actor, payload }) {
  const query = `
    INSERT INTO audit_logs (table_name, operation, row_id, actor, payload)
    VALUES ($1, $2, $3, $4, $5)
  `
  const values = [tableName, operation, rowId, actor, JSON.stringify(payload)]

  if (client) {
    await client.query(query, values)
  } else {
    const c = await pool.connect()
    try {
      await c.query(query, values)
    } finally {
      c.release()
    }
  }
}
