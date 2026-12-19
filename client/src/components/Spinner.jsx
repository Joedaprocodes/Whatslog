import React from 'react'

export default function Spinner({ size = 'md' }) {
  const s = { sm: 'w-5 h-5', md: 'w-9 h-9', lg: 'w-14 h-14' }
  const bar = { sm: 'w-1.5 h-1.5', md: 'w-2.5 h-2.5', lg: 'w-4 h-4' }
  const key = s[size] ? size : 'md'
  return (
    <div
      className={[s[key], 'nb-border nb-shadow-sm bg-[var(--color-accent)] flex items-center justify-center animate-spin'].join(' ')}
      role="status" aria-label="Loading"
    >
      <div className={[bar[key], 'bg-[var(--color-text)] rounded-full'].join(' ')} />
    </div>
  )
}
