import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, StickyNote, AlertCircle, Inbox, Plus } from 'lucide-react'
import { getEvents }         from '../../api/events.js'
import { getNotes }          from '../../api/notes.js'
import { getPendingPrompts } from '../../api/pendingPrompts.js'
import EventCard             from './EventCard.jsx'
import NoteCard              from './NoteCard.jsx'
import PendingPromptCard     from './PendingPromptCard.jsx'
import CreateModal           from './CreateModal.jsx'
import FAB                   from '../../components/FAB.jsx'
import Button                from '../../components/Button.jsx'
import Spinner               from '../../components/Spinner.jsx'

function SectionLabel({ icon: Icon, label, count }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <div className="w-6 h-6 shrink-0 flex items-center justify-center bg-[var(--color-accent)] nb-border nb-shadow-sm">
        <Icon size={13} className="text-black" />
      </div>
      <span className="nb-page-kicker">{label}</span>
      {count != null && (
        <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold text-[var(--color-text-faint)]">
          {String(count).padStart(2, '0')}
        </span>
      )}
      <div className="flex-1 nb-border-t opacity-20" />
    </div>
  )
}

export default function HomeTab() {
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem,  setEditItem]  = useState(null)

  const { data: events  = [], isLoading: el } = useQuery({ queryKey: ['events'],          queryFn: getEvents })
  const { data: notes   = [], isLoading: nl } = useQuery({ queryKey: ['notes'],           queryFn: getNotes  })
  const { data: prompts = [] }                = useQuery({ queryKey: ['pending-prompts'], queryFn: getPendingPrompts, refetchInterval: 15_000 })

  const pinnedNotes  = notes.filter(n => n.pinned)
  const feedEvents   = events.map(e => ({ ...e, _type: 'event' }))
  const feedNotes    = notes.filter(n => !n.pinned).map(n => ({ ...n, _type: 'note' }))
  const feed         = [...feedEvents, ...feedNotes].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  const isEmpty      = !el && !nl && feed.length === 0 && pinnedNotes.length === 0 && prompts.length === 0

  function openCreate() { setEditItem(null); setModalOpen(true) }
  function openEdit(item) { setEditItem(item); setModalOpen(true) }

  return (
    <div className="page-shell page-shell--with-fab">
      <div className="flex flex-col gap-2">
        <span className="nb-page-kicker w-fit">Your brain, on record</span>
        <h1 className="nb-page-title">Every little thing.</h1>
        <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-md">
          Events, notes and reminders — captured from WhatsApp, all in one place.
        </p>
      </div>

      {(prompts.length > 0 || pinnedNotes.length > 0 || !isEmpty) && (
        <div className="flex flex-col gap-3">
          {prompts.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionLabel icon={AlertCircle} label="Needs attention" count={prompts.length} />
              {prompts.map(p => <PendingPromptCard key={p.id} prompt={p} />)}
            </div>
          )}

          {pinnedNotes.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionLabel icon={StickyNote} label="Pinned" count={pinnedNotes.length} />
              {pinnedNotes.map(n => <NoteCard key={n.id} note={n} onEdit={openEdit} />)}
            </div>
          )}

          {feed.length > 0 && (
            <div className="flex flex-col gap-3">
              <SectionLabel icon={CalendarClock} label="Recent" count={feed.length} />
              {feed.map(item =>
                item._type === 'event'
                  ? <EventCard key={`e-${item.id}`} event={item} onEdit={openEdit} />
                  : <NoteCard  key={`n-${item.id}`} note={item}  onEdit={openEdit} />
              )}
            </div>
          )}
        </div>
      )}

      {(el || nl) && (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Spinner size="lg" />
          <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-faint)]">Loading your stuff...</span>
        </div>
      )}

      {isEmpty && (
        <div className="empty-state">
          <div className="w-16 h-16 flex items-center justify-center bg-[var(--color-accent)] nb-border nb-shadow-md">
            <Inbox size={30} className="text-black" strokeWidth={2} />
          </div>
          <p className="font-[family-name:var(--font-display)] font-black text-xl uppercase text-[var(--color-text)]">
            Nothing here yet
          </p>
          <p className="font-[family-name:var(--font-body)] text-sm text-[var(--color-text-muted)] max-w-xs leading-relaxed">
            Tap <strong>+</strong> to create an event or note, react with 📝 in a WhatsApp group, or upload a flyer.
          </p>
          <Button variant="dark" icon={<Plus size={15} />} onClick={openCreate} className="mt-2 w-fit">
            Create your first item
          </Button>
        </div>
      )}

      <FAB onClick={openCreate} />

      <CreateModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditItem(null) }}
        initialItem={editItem}
      />
    </div>
  )
}
