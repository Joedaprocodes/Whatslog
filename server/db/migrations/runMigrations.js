import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import pool from '../pool.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export async function runMigrations() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const files = (await fs.readdir(__dirname))
    .filter((f) => f.endsWith('.sql'))
    .sort()

  for (const file of files) {
    const { rowCount } = await pool.query(
      'SELECT 1 FROM schema_migrations WHERE filename = $1',
      [file]
    )
    if (rowCount > 0) continue

    const sql = await fs.readFile(path.join(__dirname, file), 'utf8')
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file])
      await client.query('COMMIT')
      console.log(`✓ migration applied: ${file}`)
    } catch (err) {
      await client.query('ROLLBACK')
      throw new Error(`Migration failed [${file}]: ${err.message}`)
    } finally {
      client.release()
    }
  }
}
