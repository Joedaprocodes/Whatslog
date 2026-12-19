import React from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { Home, CalendarDays, Users, Settings } from 'lucide-react'

const tabs = [
  { to: '/',         end: true,  Icon: Home,         label: 'Home'     },
  { to: '/calendar', end: false, Icon: CalendarDays,  label: 'Calendar' },
  { to: '/groups',   end: false, Icon: Users,         label: 'Groups'   },
  { to: '/settings', end: false, Icon: Settings,      label: 'Settings' },
]

function pageTitle(pathname) {
  if (pathname === '/')           return 'Home'
  if (pathname.startsWith('/cal')) return 'Calendar'
  if (pathname.startsWith('/gro')) return 'Groups'
  if (pathname.startsWith('/set')) return 'Settings'
  return 'Whatslog'
}

export default function Layout() {
  const { pathname } = useLocation()
  return (
    <div className="flex flex-col h-dvh bg-[var(--color-bg)] overflow-hidden">
      <header className="shrink-0 nb-border-b bg-[var(--color-surface)]">
        <div className="mx-auto w-full max-w-[var(--page-max)] px-[var(--page-x)] h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 shrink-0 flex items-center justify-center font-[family-name:var(--font-display)] text-sm font-black text-black nb-shadow-sm"
              style={{ background: 'var(--color-accent)', border: '2px solid var(--border-color)' }}
            >
              W
            </div>
            <div className="min-w-0">
              <span className="block font-[family-name:var(--font-display)] text-base sm:text-lg font-black uppercase tracking-tight leading-none text-[var(--color-text)] truncate">
                {pageTitle(pathname)}
              </span>
              <span className="block font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.18em] text-[var(--color-text-faint)] mt-1">
                Whatslog
              </span>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-[var(--color-raised)] nb-border nb-shadow-sm">
            <span className="w-2 h-2 rounded-full bg-[var(--color-green)] border border-[var(--border-color)]" />
            <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)]">Live</span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overscroll-contain">
        <Outlet />
      </main>

      <nav className="shrink-0 nb-border-t bg-[var(--color-surface)] app-bottom-nav">
        <div className="mx-auto w-full max-w-[var(--page-max)] flex">
          {tabs.map(({ to, end, Icon, label }) => (
            <NavLink
              key={to} to={to} end={end}
              className={({ isActive }) => [
                'app-nav-link flex-1 flex flex-col items-center justify-center gap-1 py-2.5 no-underline transition-all duration-100 nb-border-r last:border-r-0 border-t-4',
                isActive
                  ? 'border-t-[var(--border-color)] bg-[var(--color-accent)] text-black'
                  : 'border-t-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-raised)]',
              ].join(' ')}
            >
              {({ isActive }) => (
                <>
                  <Icon size={20} strokeWidth={isActive ? 2.5 : 1.75} />
                  <span className={[
                    'font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-widest',
                    isActive ? 'font-bold' : '',
                  ].join(' ')}>
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
