import React from 'react'
import { Outlet, NavLink } from 'react-router-dom'

const tabs = [
  { to: '/',         end: true,  icon: '🏠', label: 'Home'     },
  { to: '/calendar', end: false, icon: '📅', label: 'Calendar' },
  { to: '/groups',   end: false, icon: '👥', label: 'Groups'   },
  { to: '/settings', end: false, icon: '⚙️', label: 'Settings' },
]

export default function Layout() {
  return (
    <div className="flex flex-col h-dvh bg-[var(--color-bg)]">
      {/* Top bar */}
      <header className="shrink-0 flex items-center px-4 py-3 border-b-[3px] border-[var(--border-color)] bg-[var(--color-surface)]">
        <span className="font-[family-name:var(--font-display)] text-xl text-[var(--color-text)] tracking-tight">
          Whatslog
        </span>
      </header>

      {/* Page content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>

      {/* Bottom tab bar */}
      <nav className="shrink-0 flex border-t-[3px] border-[var(--border-color)] bg-[var(--color-surface)]">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => [
              'flex-1 flex flex-col items-center justify-center py-2 gap-0.5 no-underline',
              'transition-colors duration-100',
              isActive
                ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-accent)]/20',
            ].join(' ')}
          >
            <span className="text-lg leading-none">{tab.icon}</span>
            <span className="text-[10px] font-[family-name:var(--font-mono)] font-bold uppercase tracking-wider">
              {tab.label}
            </span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
