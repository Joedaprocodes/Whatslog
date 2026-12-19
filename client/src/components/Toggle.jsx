import React from 'react'

export default function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <label className={`inline-flex items-center gap-3 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
      <div className="relative">
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          onChange={onChange}
          disabled={disabled}
        />
        <div
          className={[
            'w-12 h-6',
            'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
            'shadow-[var(--shadow-sm)]',
            'transition-colors duration-100',
            checked ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-surface)]',
          ].join(' ')}
        />
        <div
          className={[
            'absolute top-0.5 h-4 w-4',
            'border-[2px] border-[color:var(--border-color)]',
            'bg-[var(--color-text)]',
            'transition-transform duration-100',
            checked ? 'translate-x-6' : 'translate-x-0.5',
          ].join(' ')}
        />
      </div>
      {label && (
        <span className="font-[family-name:var(--font-body)] text-sm font-medium text-[var(--color-text)]">
          {label}
        </span>
      )}
    </label>
  )
}
