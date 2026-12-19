import React, { useEffect, useState } from 'react'
import {
  Wifi, WifiOff, KeyRound, Palette, Sun, Moon,
  RefreshCw, Terminal, Clock, Hash, Zap, Globe
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSettings, relink, requestPairingCode } from '../../api/settings.js'
import Card, { CardHeader, CardBody } from '../../components/Card.jsx'
import Badge    from '../../components/Badge.jsx'
import Button   from '../../components/Button.jsx'
import { useTheme }  from '../../App.jsx'
import { useToast }  from '../../components/Toast.jsx'
import { ACCENT_COLORS } from '../../../../shared/src/constants.js'

function SectionLabel({ icon: Icon, label }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <div className="w-6 h-6 shrink-0 flex items-center justify-center bg-[var(--color-accent)] nb-border nb-shadow-sm">
        <Icon size={13} className="text-black" />
      </div>
      <span className="nb-page-kicker">{label}</span>
      <div className="flex-1 nb-border-t opacity-20" />
    </div>
  )
}

function ReadOnlyField({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 nb-border-b last:border-b-0">
      <div className="flex items-center gap-2 text-[var(--color-text-muted)] min-w-0">
        {Icon && <Icon size={14} className="shrink-0" />}
        <span className="font-[family-name:var(--font-mono)] text-[11px] font-bold uppercase tracking-wide truncate">{label}</span>
      </div>
      <span className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--color-text)] font-bold text-right break-all">
        {value ?? '—'}
      </span>
    </div>
  )
}

export default function SettingsTab() {
  const { theme, setTheme, accent, setAccent } = useTheme()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [relinkLoading, setRelinkLoading] = useState(false)
  const [codeLoading, setCodeLoading] = useState(false)
  const [now, setNow] = useState(Date.now())

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    refetchInterval: 15_000,
  })

  const isConnected = settings?.botStatus === 'connected'
  const pairing = settings?.pairing
  const codeActive = pairing?.status === 'active' && !!pairing.code && !isConnected
  const secondsLeft = pairing?.expiresAt ? Math.max(0, Math.ceil((pairing.expiresAt - now) / 1000)) : 0
  const rateLimited = !!pairing?.retryAfter && !isConnected
  const rateLimitMinutes = rateLimited ? Math.max(1, Math.ceil((pairing.retryAfter - now) / 60_000)) : 0

  useEffect(() => {
    if (!codeActive && !rateLimited) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [codeActive, rateLimited])

  async function refreshSettings() {
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
  }

  async function handleNewCode() {
    setCodeLoading(true)
    try {
      await requestPairingCode()
      await refreshSettings()
      toast('Fresh pairing code issued', 'success')
    } catch (err) { toast(err.message, 'error') }
    finally { setCodeLoading(false) }
  }

  async function handleRelink() {
    setRelinkLoading(true)
    try {
      await relink()
      await refreshSettings()
      toast('Session cleared — a fresh code will appear below', 'success')
    } catch (err) { toast(err.message, 'error') }
    finally { setRelinkLoading(false) }
  }

  return (
    <div className="page-shell">
      <div className="flex flex-col gap-2">
        <span className="nb-page-kicker w-fit">The control room</span>
        <h1 className="nb-page-title">Settings.</h1>
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-md">
          Connection, configuration and the way things look.
        </p>
      </div>

      <SectionLabel icon={Wifi} label="Bot status" />
      <Card shadow="md">
        <CardHeader divider>
          <div className="flex items-center gap-4 min-w-0">
            <div className={`w-11 h-11 shrink-0 flex items-center justify-center nb-border nb-shadow-sm ${isConnected ? 'bg-[var(--color-green)]' : 'bg-[var(--color-coral)]'}`}>
              {isConnected
                ? <Wifi size={20} className="text-black" />
                : <WifiOff size={20} className="text-black" />
              }
            </div>
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-heading)] font-bold text-base text-[var(--color-text)]">WhatsApp</p>
              <p className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--color-text-muted)] mt-1 truncate">
                {settings?.ownerJid || 'Not paired'}
              </p>
            </div>
          </div>
          <Badge variant={isConnected ? 'success' : 'warning'}>
            {settings?.botStatus || 'unknown'}
          </Badge>
        </CardHeader>

        {!isConnected && (
          <CardBody>
            <div className="flex flex-col gap-3">
              {codeActive ? (
                <div className="bg-[var(--color-accent)] nb-border nb-shadow-sm px-4 py-5 flex flex-col gap-3 text-black">
                  <div className="flex items-center justify-between gap-3">
                    <span className="nb-label !text-black">Pairing code</span>
                    <span className="font-[family-name:var(--font-mono)] text-[11px] font-bold text-black">{secondsLeft}s left</span>
                  </div>
                  <span className="font-[family-name:var(--font-mono)] text-3xl sm:text-4xl font-bold tracking-[0.2em] text-black break-all">
                    {pairing.code}
                  </span>
                  <p className="font-[family-name:var(--font-body)] text-xs text-black/75 leading-relaxed">
                    WhatsApp → Settings → Linked Devices → Link a Device → <strong>Link with phone number instead</strong>. Use the account for {pairing.phoneNumber || 'the configured number'}.
                  </p>
                </div>
              ) : (
                <div className="bg-[var(--color-raised)] nb-border nb-shadow-sm px-4 py-4 flex flex-col gap-1">
                  <span className="nb-label">
                    {pairing?.status === 'failed' ? 'Code request failed' : pairing?.status === 'expired' ? 'Code expired' : 'Waiting for a fresh code'}
                  </span>
                  <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)] leading-relaxed">
                    {pairing?.status === 'failed'
                      ? pairing.error
                        ? `WhatsApp refused the request: ${pairing.error}. ${rateLimited ? `Try again in ${rateLimitMinutes} minute${rateLimitMinutes === 1 ? '' : 's'}.` : 'Try again shortly.'}`
                        : 'Check the bot terminal, then request another code.'
                      : `Request a new code and enter it on the phone within ${Math.round((pairing?.validForMs || 120_000) / 1000)} seconds.`}
                  </p>
                </div>
              )}
              <Button variant="secondary" size="sm" icon={<RefreshCw size={13} />} disabled={codeLoading || relinkLoading || rateLimited} onClick={handleNewCode}>
                {codeLoading ? 'Requesting…' : rateLimited ? `Try again in ${rateLimitMinutes}m` : 'Get new code'}
              </Button>
            </div>
          </CardBody>
        )}
      </Card>

      <SectionLabel icon={Terminal} label="Configuration" />
      <Card shadow="sm">
        <CardBody>
          <ReadOnlyField icon={Hash}  label="Bot name"         value={settings?.botName} />
          <ReadOnlyField icon={Zap}   label="Capture emoji"    value={settings?.captureEmoji} />
          <ReadOnlyField icon={Clock} label="Scanner interval" value={settings?.scannerIntervalMs ? `${settings.scannerIntervalMs / 1000}s` : null} />
          <ReadOnlyField icon={Clock} label="Reminder interval" value={settings?.reminderIntervalMs ? `${settings.reminderIntervalMs / 1000}s` : null} />
          <ReadOnlyField icon={Globe} label="Timezone"         value={settings?.timezone} />
          <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-faint)] pt-1">
            Edit <code className="font-[family-name:var(--font-mono)] bg-[var(--color-raised)] px-1 nb-border">server/config.js</code> to change these values.
          </p>
        </CardBody>
      </Card>

      <SectionLabel icon={Palette} label="Appearance" />
      <Card shadow="sm">
        <CardBody divider>
          <div className="flex items-center justify-between gap-5">
            <div className="flex flex-col gap-1.5">
              <p className="nb-label">Theme</p>
              <p className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-faint)]">
                {theme === 'dark' ? 'Dark mode on' : 'Light mode on'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="shrink-0 inline-flex items-center gap-2.5 nb-border nb-shadow-sm bg-[var(--color-raised)] px-2.5 py-2 transition-all duration-75 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:nb-shadow-md active:translate-x-[2px] active:translate-y-[2px] active:nb-shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-sky)]"
            >
              <Sun size={15} className={theme === 'dark' ? 'text-[var(--color-text-faint)]' : 'text-[var(--color-text)]'} />
              <span className="relative w-16 h-8 nb-border bg-[var(--color-surface)] shrink-0">
                <span className={[
                  'absolute top-[3px] left-[3px] w-6 h-6 nb-border nb-shadow-sm transition-transform duration-100',
                  theme === 'dark'
                    ? 'translate-x-[32px] bg-[var(--color-accent)]'
                    : 'translate-x-0 bg-[var(--color-text)]',
                ].join(' ')} />
              </span>
              <Moon size={15} className={theme === 'dark' ? 'text-[var(--color-text)]' : 'text-[var(--color-text-faint)]'} />
            </button>
          </div>
        </CardBody>

        <CardBody>
          <div className="flex flex-col gap-4">
            <p className="nb-label">Accent color</p>
            <div className="flex gap-3 flex-wrap">
              {Object.entries(ACCENT_COLORS).map(([name, hex]) => (
                <button
                  key={name}
                  onClick={() => setAccent(name)}
                  title={name}
                  aria-label={name}
                  className={[
                    'w-10 h-10 nb-border transition-all duration-75',
                    accent === name
                      ? 'nb-shadow-lg -translate-x-0.5 -translate-y-0.5 ring-2 ring-[var(--border-color)] ring-offset-1'
                      : 'nb-shadow-sm hover:nb-shadow-md',
                  ].join(' ')}
                  style={{ background: hex }}
                />
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      <SectionLabel icon={KeyRound} label="Relink WhatsApp" />
      <Card shadow="sm">
        <CardBody>
          <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] leading-relaxed">
            Clears the current WhatsApp session. A fresh pairing code will appear in the Bot Status card above.
          </p>
          <Button
            variant="danger"
            disabled={relinkLoading}
            icon={<RefreshCw size={14} />}
            onClick={handleRelink}
          >
            {relinkLoading ? 'Clearing session…' : 'Relink'}
          </Button>
        </CardBody>
      </Card>
    </div>
  )
}
