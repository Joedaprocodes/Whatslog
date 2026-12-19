import React from 'react'

const variants = {
  primary:   'bg-[var(--color-accent)] text-[var(--color-black)]',
  secondary: 'bg-[var(--color-surface)] text-[var(--color-text)]',
  danger:    'bg-[var(--color-coral)] text-[var(--color-black)]',
  ghost:     'bg-transparent text-[var(--color-text)]',
}

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3 text-base',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  ...props
}) {
  return (
    <button
      disabled={disabled}
      className={[
        // Base neubrutalism styles
        'inline-flex items-center justify-center gap-2',
        'font-[family-name:var(--font-heading)] font-bold uppercase tracking-wide',
        'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
        'rounded-[var(--radius)]',
        'shadow-[var(--shadow-md)]',
        'transition-all duration-75',
        // Hover: lift
        'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]',
        // Active: press down
        'active:translate-x-[3px] active:translate-y-[3px] active:shadow-none',
        // Focus
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-sky)]',
        // Disabled
        disabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : 'cursor-pointer',
        variants[variant],
        sizes[size],
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  )
}
