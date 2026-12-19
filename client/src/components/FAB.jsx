import React from 'react'

export default function FAB({ onClick, label = '+', className = '' }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={[
        'fixed bottom-24 right-4 z-30',
        'w-14 h-14',
        'bg-[var(--color-accent)]',
        'border-[length:var(--border-width-thick)] border-[color:var(--border-color)]',
        'shadow-[var(--shadow-lg)]',
        'rounded-[var(--radius)]',
        'font-[family-name:var(--font-heading)] font-bold text-2xl text-[var(--color-black)]',
        'flex items-center justify-center',
        'transition-all duration-75',
        'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-xl)]',
        'active:translate-x-[3px] active:translate-y-[3px] active:shadow-none',
        className,
      ].join(' ')}
    >
      {label}
    </button>
  )
}
