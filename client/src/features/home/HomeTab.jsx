import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getEvents } from '../../api/events.js'
import { getNotes } from '../../api/notes.js'
import { getPendingPrompts } from '../../api/pendingPrompts.js'
import EventCard from './EventCard.jsx'
import NoteCard from './NoteCard.jsx'
import PendingPromptCard from './PendingPromptCard.jsx'
import CreateModal from './CreateModal.jsx'
import FAB from '../../components/FAB.jsx'
import Spinner from '../../components/Spinner.jsx'

export default function HomeTab() {
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState(null)

  const { data: events = [], isLoading: eventsLoading } = useQuery({ queryKey: ['events'], queryFn: getEvents })
  const { data: notes = [],  isLoading: notesLoading  } = useQuery({ queryKey: ['notes'],  queryFn: getNotes  })
  const { data: prompts = [] } = useQuery({ queryKey: ['pending-prompts'], queryFn: getPendingPrompts, refetchInterval: 15_000 })

  const isLoading = eventsLoading || notesLoading

  // Build unified feed: merge events + notes, sort by created_at DESC, pinned notes float
  const feedItems = [
    ...events.map((e) => ({ ...e, _type: 'event' })),
    ...notes.filter((n) => !n.pinned).map((n) => ({ ...n, _type: 'note' })),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  const pinnedNotes = notes.filter((n) => n.pinned).map((n) => ({ ...n, _type: 'note' }))

  function openCreate() { setEditItem(null); setModalOpen(true) }
  function openEdit(item) { setEditItem(item); setModalOpen(true) }

  return (
    <div className="flex flex-col gap-0 pb-4">
      {/* Pending prompts */}
      {prompts.length > 0 && (
        <section className="px-4 pt-4 flex flex-col gap-3">
          <h2 className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-coral)]">
            Needs Attention
          </h2>
          {prompts.map((p) => <PendingPromptCard key={p.id} prompt={p} />)}
        </section>
      )}

      {/* Pinned notes */}
      {pinnedNotes.length > 0 && (
        <section className="px-4 pt-4 flex flex-col gap-3">
          <h2 className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text-muted)]">
            Pinned
          </h2>
          {pinnedNotes.map((n) => <NoteCard key={n.id} note={n} onEdit={openEdit} />)}
        </section>
      )}

      {/* Main feed */}
      <section className="px-4 pt-4 flex flex-col gap-3">
        {!prompts.length && !pinnedNotes.length && (
          <h2 className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text-muted)]">
            Recent
          </h2>
        )}

        {isLoading && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}

        {!isLoading && feedItems.length === 0 && (
          <div className="text-center py-16">
            <p className="font-[family-name:var(--font-heading)] text-lg text-[var(--color-text-muted)]">
              No events or notes yet
            </p>
            <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] mt-1">
              Tap + to create one, or react with 📝 in a WhatsApp group
            </p>
          </div>
        )}

        {feedItems.map((item) =>
          item._type === 'event'
            ? <EventCard key={`e-${item.id}`} event={item} onEdit={openEdit} />
            : <NoteCard  key={`n-${item.id}`} note={item}  onEdit={openEdit} />
        )}
      </section>

      <FAB onClick={openCreate} label="+" />

      <CreateModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditItem(null) }}
        initialItem={editItem}
      />
    </div>
  )
}
