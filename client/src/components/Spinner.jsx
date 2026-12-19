import React from 'react'

export default function Spinner({ size = 'md' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-8 h-8', lg: 'w-12 h-12' }
  return (
    <div
      className={[
        sizes[size],
        'border-[3px] border-[var(--border-color)]',
        'border-t-[var(--color-accent)]',
        'rounded-full animate-spin',
      ].join(' ')}
      role="status"
      aria-label="Loading"
    />
  )
}
