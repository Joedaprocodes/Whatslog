import React from 'react'
import { Pin, Tag } from 'lucide-react'
import Card, { CardHeader, CardBody, CardFooter } from '../../components/Card.jsx'
import Badge from '../../components/Badge.jsx'
import Button from '../../components/Button.jsx'

export default function NoteCard({ note, onEdit }) {
  return (
    <Card hoverable>
      <CardHeader divider>
        <div className="flex-1 min-w-0">
          <span className="nb-page-kicker !bg-[var(--color-lavender)] !text-black mb-2">Note</span>
          <h3 className="font-[family-name:var(--font-heading)] font-bold text-base sm:text-lg text-[var(--color-text)] leading-snug">
            {note.title || (
              <span className="text-[var(--color-text-faint)] font-normal italic">Untitled note</span>
            )}
          </h3>
        </div>
        <div className="shrink-0">
          {note.pinned && (
            <Badge variant="dark" icon={<Pin size={9} />}>Pinned</Badge>
          )}
        </div>
      </CardHeader>

      {(note.body || note.tags?.length > 0) && (
        <CardBody>
          {note.body && (
            <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] line-clamp-4 leading-relaxed">
              {note.body}
            </p>
          )}
          {note.tags?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {note.tags.map(tag => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-1 font-[family-name:var(--font-mono)] text-[9px] font-bold uppercase tracking-wide bg-[var(--color-lavender)] text-black nb-border nb-shadow-sm"
                >
                  <Tag size={8} />
                  {tag}
                </span>
              ))}
            </div>
          )}
        </CardBody>
      )}

      <CardFooter>
        <Button size="xs" variant="ghost" onClick={() => onEdit?.(note)}>Edit note</Button>
      </CardFooter>
    </Card>
  )
}
