import React, { useState } from 'react'
import { login } from '../../api/auth.js'
import Button from '../../components/Button.jsx'

export default function LoginScreen({ onLogin }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(password)
      onLogin()
    } catch (err) {
      setError(err.message || 'Invalid password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex items-center justify-center h-dvh bg-[var(--color-bg)] px-4">
      <div className="w-full max-w-sm">
        <h1 className="font-[family-name:var(--font-display)] text-4xl text-[var(--color-text)] mb-2">
          Whatslog
        </h1>
        <p className="font-[family-name:var(--font-body)] text-[var(--color-text-muted)] mb-8">
          Enter your password to continue
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text)]">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              className={[
                'w-full px-4 py-3',
                'bg-[var(--color-surface)] text-[var(--color-text)]',
                'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
                'shadow-[var(--shadow-sm)]',
                'font-[family-name:var(--font-body)] text-sm',
                'outline-none',
                'focus:shadow-[var(--shadow-md)] focus:-translate-x-px focus:-translate-y-px',
                'transition-all duration-75',
              ].join(' ')}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="font-[family-name:var(--font-mono)] text-xs text-[var(--color-coral)] font-bold uppercase">
              {error}
            </p>
          )}

          <Button type="submit" disabled={loading} size="lg" className="w-full">
            {loading ? 'Signing in…' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  )
}
