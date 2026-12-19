import React, { createContext, useContext, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle, AlertCircle, Info } from 'lucide-react'

const ToastContext = createContext(null)

const icons = {
  success: <CheckCircle size={15} />,
  error:   <AlertCircle size={15} />,
  info:    <Info size={15} />,
  default: <Info size={15} />,
}
const styles = {
  success: 'bg-[var(--color-green)] text-black',
  error:   'bg-[var(--color-coral)] text-black',
  info:    'bg-[var(--color-sky)] text-black',
  default: 'bg-[var(--color-surface)] text-[var(--color-text)]',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const addToast = useCallback((message, type = 'default', duration = 3500) => {
    const id = Date.now() + Math.random()
    setToasts(p => [...p, { id, message, type }])
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), duration)
  }, [])

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      {createPortal(
        <div className="fixed top-4 inset-x-4 z-[60] flex flex-col gap-2 items-center pointer-events-none">
          {toasts.map(t => (
            <div key={t.id} className={[
              'w-full max-w-sm flex items-center gap-3 px-4 py-3',
              'nb-border nb-shadow-md',
              'font-[family-name:var(--font-body)] text-sm font-medium',
              'pointer-events-auto',
              styles[t.type] ?? styles.default,
            ].join(' ')}>
              {icons[t.type] ?? icons.default}
              <span className="flex-1">{t.message}</span>
            </div>
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be inside ToastProvider')
  return ctx
}
