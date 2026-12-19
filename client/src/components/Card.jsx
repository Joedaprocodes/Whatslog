import React from 'react'

const shadows = {
  sm: 'shadow-[var(--shadow-sm)]',
  md: 'shadow-[var(--shadow-md)]',
  lg: 'shadow-[var(--shadow-lg)]',
}

export default function Card({
  children,
  shadow = 'md',
  hoverable = false,
  className = '',
  onClick,
  ...props
}) {
  return (
    <div
      onClick={onClick}
      className={[
        'bg-[var(--color-surface)]',
        'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
        'rounded-[var(--radius)]',
        shadows[shadow],
        hoverable ? 'transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)] cursor-pointer' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  )
}
