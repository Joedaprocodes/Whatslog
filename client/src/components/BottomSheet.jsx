import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'

export default function BottomSheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        className={[
          'relative z-10 w-full',
          'bg-[var(--color-surface)]',
          'border-t-[length:var(--border-width-thick)] border-x-[length:var(--border-width-thick)] border-[color:var(--border-color)]',
          'shadow-[var(--shadow-xl)]',
          'rounded-[var(--radius)]',
          'max-h-[80dvh] overflow-y-auto',
          'pb-safe',
        ].join(' ')}
      >
        <div className="flex items-center justify-between p-4 border-b-[3px] border-[var(--border-color)]">
          <h3 className="font-[family-name:var(--font-heading)] font-bold text-base uppercase">
            {title}
          </h3>
          <button onClick={onClose} className="text-2xl leading-none font-bold hover:opacity-70" aria-label="Close">
            ×
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  )
}
