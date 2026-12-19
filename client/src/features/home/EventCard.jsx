import React from 'react'
import { Calendar, MapPin, ExternalLink, AlertTriangle, CheckCircle } from 'lucide-react'
import Card, { CardHeader, CardBody, CardFooter } from '../../components/Card.jsx'
import Badge from '../../components/Badge.jsx'
import Button from '../../components/Button.jsx'
import { updateEvent } from '../../api/events.js'
import { useQueryClient } from '@tanstack/react-query'

export default function EventCard({ event, onEdit }) {
  const qc = useQueryClient()

  const dateStr = event.date
    ? new Date(event.date).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })
    : null

  async function handleMarkRegistered() {
    await updateEvent(event.id, { is_registered: true })
    qc.invalidateQueries({ queryKey: ['events'] })
  }

  return (
    <Card hoverable>
      <CardHeader divider>
        <div className="flex-1 min-w-0">
          <span className="nb-page-kicker !bg-[var(--color-sky)] !text-black mb-2">Event</span>
          <h3 className="font-[family-name:var(--font-heading)] font-bold text-base sm:text-lg text-[var(--color-text)] leading-snug line-clamp-2">
            {event.title}
          </h3>
        </div>
        <div className="flex flex-col gap-1.5 items-end shrink-0">
          {event.needs_registration && !event.is_registered && (
            <Badge variant="warning" icon={<AlertTriangle size={9} />}>Register</Badge>
          )}
          {event.is_registered && (
            <Badge variant="success" icon={<CheckCircle size={9} />}>Registered</Badge>
          )}
        </div>
      </CardHeader>

      <CardBody>
        {dateStr && (
          <div className="flex items-start gap-2.5 text-[var(--color-text-muted)]">
            <span className="shrink-0 mt-0.5 w-4 h-4 flex items-center"><Calendar size={14} /></span>
            <span className="font-[family-name:var(--font-mono)] text-[11px] leading-relaxed break-words min-w-0">{dateStr}</span>
          </div>
        )}
        {event.location && (
          <div className="flex items-start gap-2.5 text-[var(--color-text-muted)]">
            <span className="shrink-0 mt-0.5 w-4 h-4 flex items-center"><MapPin size={14} /></span>
            <span className="font-[family-name:var(--font-mono)] text-[11px] leading-relaxed break-words min-w-0">{event.location}</span>
          </div>
        )}
        {event.description && (
          <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] line-clamp-2 leading-relaxed">
            {event.description}
          </p>
        )}
      </CardBody>

      <CardFooter>
        {event.registration_url && (
          <a
            href={event.registration_url}
            target="_blank"
            rel="noopener noreferrer"
            className={[
              'inline-flex items-center gap-1.5 px-3 py-1.5',
              'font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-wide',
              'bg-[var(--color-sky)] text-black nb-border nb-shadow-sm',
              'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:nb-shadow-md transition-all duration-75',
            ].join(' ')}
          >
            <ExternalLink size={11} />
            Register
          </a>
        )}
        {event.needs_registration && !event.is_registered && (
          <Button size="xs" variant="secondary" onClick={handleMarkRegistered}>
            Mark Registered
          </Button>
        )}
        <Button size="xs" variant="ghost" onClick={() => onEdit?.(event)}>Edit</Button>
      </CardFooter>
    </Card>
  )
}
