import React from 'react'

export default function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <label className={`inline-flex items-center gap-3 ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
      <div className="relative">
        <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} disabled={disabled} />
        <div className={[
          'w-12 h-7 nb-border nb-shadow-sm transition-colors duration-100',
          checked ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-raised)]',
        ].join(' ')} />
        <div className={[
          'absolute top-[3px] w-5 h-5 nb-border bg-[var(--color-text)] transition-transform duration-100',
          checked ? 'translate-x-[25px]' : 'translate-x-[2px]',
        ].join(' ')} />
      </div>
      {label && <span className="font-[family-name:var(--font-mono)] text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">{label}</span>}
    </label>
  )
}
