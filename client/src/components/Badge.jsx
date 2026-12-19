import React from 'react'

const variants = {
  default: 'bg-[var(--color-surface)] text-[var(--color-text)]',
  accent:  'bg-[var(--color-accent)] text-[var(--color-black)]',
  warning: 'bg-[var(--color-coral)] text-[var(--color-black)]',
  success: 'bg-[var(--color-green)] text-[var(--color-black)]',
  info:    'bg-[var(--color-sky)] text-[var(--color-black)]',
}

export default function Badge({ children, variant = 'default', className = '' }) {
  return (
    <span
      className={[
        'inline-flex items-center px-2 py-0.5',
        'text-xs font-[family-name:var(--font-mono)] font-bold uppercase tracking-wider',
        'border-[length:var(--border-width-thin)] border-[color:var(--border-color)]',
        'rounded-[var(--radius)]',
        'shadow-[var(--shadow-sm)]',
        variants[variant],
        className,
      ].join(' ')}
    >
      {children}
    </span>
  )
}
