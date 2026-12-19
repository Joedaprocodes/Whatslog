import { Router } from 'express'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

const SESSION_TTL_HOURS = 24

router.post('/login', async (req, res, next) => {
  try {
    const { password } = req.body
    if (!password) return res.status(400).json({ error: 'Password required' })

    const appPassword = process.env.APP_PASSWORD || ''
    const matches = appPassword.length > 0 &&
      password.length === appPassword.length &&
      crypto.timingSafeEqual(Buffer.from(password), Buffer.from(appPassword))

    if (!matches) return res.status(401).json({ error: 'Invalid password' })

    const jti = uuidv4()
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000)

    const token = jwt.sign({ jti }, process.env.APP_PASSWORD, {
      expiresIn: `${SESSION_TTL_HOURS}h`,
    })

    await pool.query(
      'INSERT INTO sessions (token_jti, expires_at) VALUES ($1, $2)',
      [jti, expiresAt]
    )

    res
      .cookie('token', token, {
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_TTL_HOURS * 60 * 60 * 1000,
      })
      .json({ ok: true })
  } catch (err) {
    next(err)
  }
})

router.get('/me', authenticate, (req, res) => {
  res.json({ session: req.session })
})

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await pool.query(
      'UPDATE sessions SET revoked = true WHERE token_jti = $1',
      [req.session.jti]
    )
    res.clearCookie('token').json({ ok: true })
  } catch (err) {
    next(err)
  }
})

export default router
