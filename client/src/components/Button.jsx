import React from 'react'

const variants = {
  primary:   'bg-[var(--color-accent)] text-black',
  secondary: 'bg-[var(--color-surface)] text-[var(--color-text)]',
  danger:    'bg-[var(--color-coral)] text-black',
  ghost:     'bg-transparent text-[var(--color-text)] !shadow-none hover:bg-[var(--color-raised)]',
  dark:      'bg-[var(--color-text)] text-[var(--color-bg)]',
}
const sizes = {
  xs: 'px-2.5 py-1.5 text-[10px] gap-1.5',
  sm: 'px-3 py-2 text-xs gap-1.5',
  md: 'px-4 py-2.5 text-sm gap-2',
  lg: 'px-6 py-3.5 text-base gap-2.5',
}

export default function Button({ children, variant = 'primary', size = 'md', icon, iconRight, className = '', disabled, ...props }) {
  const isGhost = variant === 'ghost'
  return (
    <button
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center',
        'font-[family-name:var(--font-heading)] font-bold uppercase tracking-wide rounded-none',
        'nb-border',
        isGhost ? '' : 'nb-shadow-md',
        'transition-all duration-75 cursor-pointer select-none',
        isGhost ? 'hover:bg-[var(--color-raised)]' : 'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:nb-shadow-lg',
        isGhost ? '' : 'active:translate-x-[3px] active:translate-y-[3px] active:nb-shadow-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-sky)]',
        disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : '',
        variants[variant] ?? variants.primary,
        sizes[size] ?? sizes.md,
        className,
      ].filter(Boolean).join(' ')}
      {...props}
    >
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      {children}
      {iconRight && <span className="shrink-0 flex items-center">{iconRight}</span>}
    </button>
  )
}
