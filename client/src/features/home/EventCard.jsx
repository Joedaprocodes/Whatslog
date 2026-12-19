import React from 'react'
import Card from '../../components/Card.jsx'
import Badge from '../../components/Badge.jsx'
import Button from '../../components/Button.jsx'
import { updateEvent } from '../../api/events.js'
import { useQueryClient } from '@tanstack/react-query'

export default function EventCard({ event, onEdit }) {
  const qc = useQueryClient()

  async function handleMarkRegistered() {
    await updateEvent(event.id, { is_registered: true })
    qc.invalidateQueries({ queryKey: ['events'] })
  }

  const dateStr = event.date
    ? new Date(event.date).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })
    : null

  return (
    <Card hoverable className="p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-[family-name:var(--font-heading)] font-bold text-base text-[var(--color-text)] leading-tight">
          {event.title}
        </h3>
        <div className="flex gap-1 shrink-0">
          <Badge variant="accent">Event</Badge>
          {event.needs_registration && <Badge variant="warning">Register!</Badge>}
        </div>
      </div>

      {dateStr && (
        <p className="font-[family-name:var(--font-mono)] text-xs text-[var(--color-text-muted)]">
          📅 {dateStr}
        </p>
      )}
      {event.location && (
        <p className="font-[family-name:var(--font-mono)] text-xs text-[var(--color-text-muted)]">
          📍 {event.location}
        </p>
      )}
      {event.description && (
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text)] line-clamp-2">
          {event.description}
        </p>
      )}

      <div className="flex gap-2 flex-wrap mt-1">
        {event.registration_url && (
          <a
            href={event.registration_url}
            target="_blank"
            rel="noopener noreferrer"
            className={[
              'inline-flex items-center px-3 py-1',
              'font-[family-name:var(--font-mono)] text-xs font-bold uppercase',
              'bg-[var(--color-sky)] text-black',
              'border-[2px] border-[var(--border-color)]',
              'shadow-[var(--shadow-sm)]',
              'hover:-translate-x-px hover:-translate-y-px hover:shadow-[var(--shadow-md)]',
              'transition-all duration-75',
            ].join(' ')}
          >
            Register ↗
          </a>
        )}
        {event.needs_registration && (
          <Button size="sm" variant="secondary" onClick={handleMarkRegistered}>
            Mark Registered
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => onEdit?.(event)}>
          Edit
        </Button>
      </div>
    </Card>
  )
}
