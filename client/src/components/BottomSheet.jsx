import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export default function BottomSheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full bg-[var(--color-surface)] nb-border-t nb-border-x nb-shadow-xl max-h-[85dvh] flex flex-col rounded-none">
        <div className="shrink-0 h-1.5 bg-[var(--color-accent)] nb-border-b" />
        <div className="shrink-0 flex items-center justify-between px-5 py-4 nb-border-b bg-[var(--color-raised)]">
          <h3 className="font-[family-name:var(--font-display)] font-black text-base uppercase tracking-tight text-[var(--color-text)]">
            {title}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-none nb-border nb-shadow-sm bg-[var(--color-surface)] hover:bg-[var(--color-accent)] transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto p-5 flex flex-col gap-4">{children}</div>
      </div>
    </div>,
    document.body
  )
}
