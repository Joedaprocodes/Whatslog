import React from 'react'

const variants = {
  default: 'bg-[var(--color-surface)] text-[var(--color-text)]',
  accent:  'bg-[var(--color-accent)] text-black',
  warning: 'bg-[var(--color-coral)] text-black',
  success: 'bg-[var(--color-green)] text-black',
  info:    'bg-[var(--color-sky)] text-black',
  muted:   'bg-[var(--color-raised)] text-[var(--color-text-muted)]',
  dark:    'bg-[var(--color-text)] text-[var(--color-bg)]',
}

export default function Badge({ children, variant = 'default', icon, className = '' }) {
  return (
    <span className={[
      'inline-flex items-center gap-1.5 px-2.5 py-1',
      'font-[family-name:var(--font-mono)] text-[9px] font-bold uppercase tracking-widest leading-none',
      'nb-border nb-shadow-sm rounded-none shrink-0',
      variants[variant] ?? variants.default,
      className,
    ].filter(Boolean).join(' ')}>
      {icon && <span className="w-3 h-3 shrink-0 flex items-center">{icon}</span>}
      {children}
    </span>
  )
}
