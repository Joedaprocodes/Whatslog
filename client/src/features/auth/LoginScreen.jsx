import React, { useState } from 'react'
import { Lock, ArrowRight, AlertCircle, Sparkles } from 'lucide-react'
import { login } from '../../api/auth.js'
import Button from '../../components/Button.jsx'

export default function LoginScreen({ onLogin }) {
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(password)
      onLogin()
    } catch {
      setError('Incorrect password. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <div
        className="w-full py-12 sm:py-16 nb-border-b"
        style={{ background: 'var(--color-accent)' }}
      >
        <div className="mx-auto w-full max-w-[var(--page-max)] px-[var(--page-x)] flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 flex items-center justify-center font-[family-name:var(--font-display)] font-black text-2xl text-black nb-border nb-shadow-md"
              style={{ border: '3px solid #000' }}
            >
              W
            </div>
            <div className="flex flex-col gap-1">
              <span className="nb-page-kicker !bg-black !text-white">Your second brain</span>
              <span className="font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-black">
                Whatslog
              </span>
            </div>
          </div>
          <p className="font-[family-name:var(--font-body)] text-sm text-black/75 max-w-sm leading-relaxed">
            Your WhatsApp assistant for events, notes, and reminders — all in one place.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-start justify-center px-[var(--page-x)] py-10 sm:py-14">
        <div className="w-full max-w-sm flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="nb-page-title">Sign in.</h1>
            <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)]">
              Enter your app password to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5 bg-[var(--color-surface)] nb-border nb-shadow-lg p-5 sm:p-6">
            <div className="flex flex-col gap-2">
              <label className="nb-label">Password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoFocus
                  placeholder="••••••••"
                  className="nb-input pl-10"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-[var(--color-coral)] nb-border nb-shadow-sm text-black">
                <AlertCircle size={15} />
                <span className="font-[family-name:var(--font-mono)] text-xs font-bold">{error}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="dark"
              size="lg"
              disabled={loading || !password}
              iconRight={!loading ? <ArrowRight size={16} /> : null}
              className="w-full"
            >
              {loading ? 'Signing in…' : 'Sign In'}
            </Button>
          </form>

          <div className="flex items-center gap-2 px-1 text-[var(--color-text-faint)]">
            <Sparkles size={12} />
            <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-widest">
              Captured quietly, found instantly
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
