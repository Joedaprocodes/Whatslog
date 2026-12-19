import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'

export default function Modal({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      {/* Modal panel */}
      <div
        className={[
          'relative z-10 w-full max-w-lg',
          'bg-[var(--color-surface)]',
          'border-[length:var(--border-width-thick)] border-[color:var(--border-color)]',
          'shadow-[var(--shadow-xl)]',
          'rounded-[var(--radius)]',
          'max-h-[90dvh] overflow-y-auto',
        ].join(' ')}
      >
        {title && (
          <div className="flex items-center justify-between p-4 border-b-[3px] border-[var(--border-color)]">
            <h2 className="font-[family-name:var(--font-heading)] font-bold text-lg uppercase">
              {title}
            </h2>
            <button
              onClick={onClose}
              className="text-2xl leading-none font-bold hover:opacity-70"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        )}
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  )
}
