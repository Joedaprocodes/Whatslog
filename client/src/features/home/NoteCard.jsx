import React from 'react'
import Card from '../../components/Card.jsx'
import Badge from '../../components/Badge.jsx'
import Button from '../../components/Button.jsx'

export default function NoteCard({ note, onEdit }) {
  return (
    <Card hoverable className="p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-base text-[var(--color-text)] leading-tight">
          {note.title || <span className="text-[var(--color-text-muted)] italic">Untitled</span>}
        </h3>
        <div className="flex gap-1 shrink-0">
          {note.pinned && <Badge variant="info">📌 Pinned</Badge>}
          <Badge>Note</Badge>
        </div>
      </div>

      {note.body && (
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text)] line-clamp-3">
          {note.body}
        </p>
      )}

      {note.tags?.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {note.tags.map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 text-xs font-[family-name:var(--font-mono)] bg-[var(--color-lavender)] text-black border border-[var(--border-color)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2 mt-1">
        <Button size="sm" variant="ghost" onClick={() => onEdit?.(note)}>
          Edit
        </Button>
      </div>
    </Card>
  )
}
