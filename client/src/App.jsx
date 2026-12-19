import React, { createContext, useContext, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from './components/Toast.jsx'
import Layout from './components/Layout.jsx'
import LoginScreen from './features/auth/LoginScreen.jsx'
import HomeTab from './features/home/HomeTab.jsx'
import CalendarTab from './features/calendar/CalendarTab.jsx'
import GroupsTab from './features/groups/GroupsTab.jsx'
import SettingsTab from './features/settings/SettingsTab.jsx'
import { me } from './api/auth.js'
import { ACCENT_COLORS, DEFAULT_ACCENT } from '../../shared/src/constants.js'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error?.name === 'UnauthorizedError') return false
        return failureCount < 1
      },
      staleTime: 30_000,
    },
  },
})

// ── Theme context ──────────────────────────────────────────────
export const ThemeContext = createContext(null)

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light')
  const [accent, setAccent] = useState(() => localStorage.getItem('accent') || DEFAULT_ACCENT)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    const hex = ACCENT_COLORS[accent] || ACCENT_COLORS[DEFAULT_ACCENT]
    document.documentElement.style.setProperty('--color-accent', hex)
    localStorage.setItem('accent', accent)
  }, [accent])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() { return useContext(ThemeContext) }

// ── Auth gate ──────────────────────────────────────────────────
function AuthGate({ children }) {
  const [status, setStatus] = useState('loading') // 'loading' | 'authenticated' | 'unauthenticated'

  useEffect(() => {
    me()
      .then(() => setStatus('authenticated'))
      .catch(() => setStatus('unauthenticated'))
  }, [])

  if (status === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center gap-5 h-dvh bg-[var(--color-bg)]">
        <div className="w-12 h-12 flex items-center justify-center bg-[var(--color-accent)] nb-border nb-shadow-md animate-spin">
          <div className="w-4 h-4 bg-[var(--color-text)]" />
        </div>
        <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">Waking up Whatslog...</span>
      </div>
    )
  }

  if (status === 'unauthenticated') return <LoginScreen onLogin={() => setStatus('authenticated')} />
  return children
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <AuthGate>
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<HomeTab />} />
                  <Route path="calendar" element={<CalendarTab />} />
                  <Route path="groups" element={<GroupsTab />} />
                  <Route path="settings" element={<SettingsTab />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AuthGate>
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

