import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const h = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-[var(--color-surface)] nb-border nb-shadow-xl max-h-[92dvh] flex flex-col rounded-none">
        <div className="h-2 shrink-0 bg-[var(--color-accent)] nb-border-b" />
        {title && (
          <div className="shrink-0 flex items-center justify-between px-5 py-4 nb-border-b bg-[var(--color-raised)]">
            <h2 className="font-[family-name:var(--font-display)] font-black text-base uppercase tracking-tight text-[var(--color-text)]">
              {title}
            </h2>
            <button
              onClick={onClose}
              className="p-1.5 rounded-none nb-border nb-shadow-sm bg-[var(--color-surface)] hover:bg-[var(--color-accent)] transition-colors"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">{children}</div>
      </div>
    </div>,
    document.body
  )
}
