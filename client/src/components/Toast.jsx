import React, { createContext, useContext, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const addToast = useCallback((message, type = 'default', duration = 3000) => {
    const id = Date.now()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration)
  }, [])

  const typeStyles = {
    default: 'bg-[var(--color-surface)]',
    success: 'bg-[var(--color-green)]',
    error:   'bg-[var(--color-coral)]',
    info:    'bg-[var(--color-sky)]',
  }

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      {createPortal(
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[90vw] max-w-sm pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={[
                typeStyles[t.type] || typeStyles.default,
                'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
                'shadow-[var(--shadow-md)]',
                'px-4 py-3',
                'font-[family-name:var(--font-body)] text-sm font-medium text-[var(--color-text)]',
                'pointer-events-auto',
              ].join(' ')}
            >
              {t.message}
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
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
