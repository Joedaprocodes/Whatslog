import React from 'react'

export default function Card({ children, shadow = 'md', hoverable, onClick, className = '' }) {
  const sh = { none: '', sm: 'nb-shadow-sm', md: 'nb-shadow-md', lg: 'nb-shadow-lg' }
  return (
    <div
      onClick={onClick}
      className={[
        'bg-[var(--color-surface)] nb-border rounded-none',
        sh[shadow] ?? 'nb-shadow-md',
        hoverable ? 'transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:nb-shadow-lg cursor-pointer' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '', divider = false }) {
  return (
    <div className={['flex items-start justify-between gap-4 px-4 py-4 sm:px-5', divider ? 'nb-border-b' : '', className].join(' ')}>
      {children}
    </div>
  )
}

export function CardBody({ children, className = '', divider = false }) {
  return (
    <div className={['px-4 py-4 sm:px-5 flex flex-col gap-3', divider ? 'nb-border-b' : '', className].join(' ')}>
      {children}
    </div>
  )
}

export function CardMeta({ children, className = '' }) {
  return <div className={['px-4 pb-4 sm:px-5 flex flex-col gap-2.5', className].join(' ')}>{children}</div>
}

export function CardMetaRow({ icon, children }) {
  return (
    <div className="flex items-start gap-2.5 text-[var(--color-text-muted)]">
      <span className="shrink-0 mt-0.5 w-3.5 h-3.5 flex items-center">{icon}</span>
      <span className="font-[family-name:var(--font-mono)] text-[11px] leading-relaxed break-words min-w-0">{children}</span>
    </div>
  )
}

export function CardFooter({ children, className = '' }) {
  return (
    <div className={['px-4 py-3 sm:px-5 flex flex-wrap gap-2.5 items-center nb-border-t bg-[var(--color-raised)]', className].join(' ')}>
      {children}
    </div>
  )
}
