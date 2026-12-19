import React from 'react'
import { Plus } from 'lucide-react'

export default function FAB({ onClick, label = 'New', className = '' }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={[
        'app-fab fixed right-4 sm:right-8 z-30',
        'w-14 h-14 flex items-center justify-center',
        'bg-[var(--color-accent)] text-black',
        'nb-border nb-shadow-lg rounded-none',
        'transition-all duration-75',
        'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:nb-shadow-xl',
        'active:translate-x-[3px] active:translate-y-[3px] active:nb-shadow-none',
        className,
      ].filter(Boolean).join(' ')}
    >
      <Plus size={24} strokeWidth={2.5} />
    </button>
  )
}
