import jwt from 'jsonwebtoken'
import pool from '../db/pool.js'

export async function authenticate(req, res, next) {
  const token = req.cookies?.token
  if (!token) return res.status(401).json({ error: 'Unauthorised' })

  let payload
  try {
    payload = jwt.verify(token, process.env.APP_PASSWORD)
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }

  try {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM sessions
       WHERE token_jti = $1 AND revoked = false AND expires_at > NOW()`,
      [payload.jti]
    )
    if (rowCount === 0) return res.status(401).json({ error: 'Session revoked or expired' })
  } catch (err) {
    return next(err)
  }

  req.session = payload
  next()
}
