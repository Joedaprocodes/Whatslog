import pg from 'pg'

const { Pool } = pg

let _pool = null

function getPool() {
  if (!_pool) {
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    })
    _pool.on('error', (err) => {
      console.error('Unexpected pg pool error:', err)
    })
  }
  return _pool
}

// Proxy so callers can keep using `pool.query(...)` and `pool.connect()` unchanged
const pool = new Proxy({}, {
  get(_target, prop) {
    const p = getPool()
    const val = p[prop]
    return typeof val === 'function' ? val.bind(p) : val
  }
})

export default pool
