import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSettings } from '../../api/settings.js'
import { relink } from '../../api/settings.js'
import Card from '../../components/Card.jsx'
import Badge from '../../components/Badge.jsx'
import Button from '../../components/Button.jsx'
import { useTheme } from '../../App.jsx'
import { useToast } from '../../components/Toast.jsx'
import { ACCENT_COLORS } from '../../../../shared/src/constants.js'

function Field({ label, value }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase font-bold text-[var(--color-text-muted)]">
        {label}
      </span>
      <span className="font-[family-name:var(--font-mono)] text-sm text-[var(--color-text)] break-all">
        {value ?? '—'}
      </span>
    </div>
  )
}

export default function SettingsTab() {
  const { theme, setTheme, accent, setAccent } = useTheme()
  const toast = useToast()
  const [relinkToken, setRelinkToken] = useState('')
  const [relinkLoading, setRelinkLoading] = useState(false)

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings, refetchInterval: 15_000 })

  async function handleRelink() {
    if (!relinkToken) return toast('Enter your PAIRING_TOKEN first', 'error')
    setRelinkLoading(true)
    try {
      await relink(relinkToken)
      toast('Auth cleared — scan the new QR in the terminal', 'success')
      setRelinkToken('')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setRelinkLoading(false)
    }
  }

  return (
    <div className="p-4 flex flex-col gap-4 pb-8">
      <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--color-text)]">Settings</h2>

      {/* Bot status */}
      <Card className="p-4 flex flex-col gap-3">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">Bot Status</h3>
        <div className="flex items-center gap-2">
          <Badge variant={settings?.botStatus === 'connected' ? 'success' : 'warning'}>
            {settings?.botStatus || 'unknown'}
          </Badge>
          <span className="font-[family-name:var(--font-mono)] text-xs text-[var(--color-text-muted)]">
            {settings?.ownerJid || 'not bound'}
          </span>
        </div>
      </Card>

      {/* Pairing code banner */}
      {settings?.pairingCode && settings?.botStatus !== 'connected' && (
        <Card className="p-4 flex flex-col gap-3 border-[4px] border-[var(--color-accent)]">
          <h3 className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">Pair Your Phone</h3>
          <div className="flex items-center justify-center py-4 border-[3px] border-[var(--border-color)] bg-[var(--color-accent)]">
            <span className="font-[family-name:var(--font-mono)] text-3xl font-bold tracking-[0.3em] text-black">
              {settings.pairingCode}
            </span>
          </div>
          <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)]">
            WhatsApp &gt; Settings &gt; Linked Devices &gt; Link a Device &gt; <strong>Link with phone number instead</strong>, then enter the code above.
          </p>
        </Card>
      )}

      {/* Config values (read-only) */}
      <Card className="p-4 flex flex-col gap-3">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">Configuration</h3>
        <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)]">
          Edit <code className="font-[family-name:var(--font-mono)]">server/config.js</code> to change these values.
        </p>
        <Field label="Bot name"       value={settings?.botName} />
        <Field label="Capture emoji"  value={settings?.captureEmoji} />
        <Field label="Scanner interval" value={settings?.scannerIntervalMs ? `${settings.scannerIntervalMs / 1000}s` : null} />
        <Field label="Reminder interval" value={settings?.reminderIntervalMs ? `${settings.reminderIntervalMs / 1000}s` : null} />
        <Field label="Timezone"       value={settings?.timezone} />
      </Card>

      {/* Appearance */}
      <Card className="p-4 flex flex-col gap-4">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">Appearance</h3>

        {/* Light / dark toggle */}
        <div className="flex flex-col gap-2">
          <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase font-bold text-[var(--color-text-muted)]">Theme</span>
          <div className="flex gap-2">
            {['light', 'dark'].map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={[
                  'flex-1 py-2 font-[family-name:var(--font-mono)] text-xs uppercase font-bold',
                  'border-[2px] border-[var(--border-color)] transition-colors',
                  theme === t ? 'bg-[var(--color-text)] text-[var(--color-bg)]' : 'bg-[var(--color-surface)] text-[var(--color-text)]',
                ].join(' ')}
              >
                {t === 'light' ? '☀️ Light' : '🌙 Dark'}
              </button>
            ))}
          </div>
        </div>

        {/* Accent color picker */}
        <div className="flex flex-col gap-2">
          <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase font-bold text-[var(--color-text-muted)]">Accent Color</span>
          <div className="flex gap-2 flex-wrap">
            {Object.entries(ACCENT_COLORS).map(([name, hex]) => (
              <button
                key={name}
                onClick={() => setAccent(name)}
                title={name}
                className={[
                  'w-10 h-10',
                  'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
                  accent === name ? 'shadow-[var(--shadow-lg)]' : 'shadow-[var(--shadow-sm)]',
                  'transition-all duration-75',
                  accent === name ? '-translate-x-0.5 -translate-y-0.5' : '',
                ].join(' ')}
                style={{ backgroundColor: hex }}
                aria-label={name}
              />
            ))}
          </div>
        </div>
      </Card>

      {/* Relink */}
      <Card className="p-4 flex flex-col gap-3">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">Relink WhatsApp</h3>
        <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)]">
          Clears the current session so a new QR appears in the terminal. Requires your <code className="font-[family-name:var(--font-mono)]">PAIRING_TOKEN</code>.
        </p>
        <input
          type="password"
          value={relinkToken}
          onChange={(e) => setRelinkToken(e.target.value)}
          placeholder="PAIRING_TOKEN"
          className={[
            'w-full px-3 py-2',
            'bg-[var(--color-surface)] text-[var(--color-text)]',
            'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
            'shadow-[var(--shadow-sm)]',
            'font-[family-name:var(--font-mono)] text-sm',
            'outline-none',
          ].join(' ')}
        />
        <Button variant="danger" disabled={relinkLoading} onClick={handleRelink}>
          {relinkLoading ? 'Relinking…' : 'Relink'}
        </Button>
      </Card>
    </div>
  )
}
