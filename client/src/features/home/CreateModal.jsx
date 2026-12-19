import React, { useState } from 'react'
import Modal from '../../components/Modal.jsx'
import Button from '../../components/Button.jsx'
import { createEvent, updateEvent } from '../../api/events.js'
import { createNote, updateNote } from '../../api/notes.js'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast.jsx'
import FlyerUpload from '../capture/FlyerUpload.jsx'

function Field({ label, children }) {
  return (
        <div className="flex flex-col gap-2">
          <label className="nb-label">{label}</label>
          {children}
        </div>
  )
}

function EventForm({ initial, onSubmit, loading }) {
  const [form, setForm] = useState({
    title:            initial?.title            || '',
    date:             initial?.date ? new Date(initial.date).toISOString().slice(0, 16) : '',
    location:         initial?.location         || '',
    registration_url: initial?.registration_url || '',
    description:      initial?.description      || '',
  })
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(form) }} className="flex flex-col gap-5">
      <Field label="Title *">
        <input className="nb-input" value={form.title} onChange={set('title')} required placeholder="Event name" />
      </Field>
      <Field label="Date & Time">
        <input type="datetime-local" className="nb-input" value={form.date} onChange={set('date')} />
      </Field>
      <Field label="Location">
        <input className="nb-input" value={form.location} onChange={set('location')} placeholder="Venue or link" />
      </Field>
      <Field label="Registration URL">
        <input type="url" className="nb-input" value={form.registration_url} onChange={set('registration_url')} placeholder="https://…" />
      </Field>
      <Field label="Description">
        <textarea rows={3} className="nb-input resize-none" value={form.description} onChange={set('description')} placeholder="Brief description…" />
      </Field>
      <Button type="submit" disabled={loading} className="w-full mt-1">
        {loading ? 'Saving…' : initial ? 'Update Event' : 'Create Event'}
      </Button>
    </form>
  )
}

function NoteForm({ initial, onSubmit, loading }) {
  const [form, setForm] = useState({
    title:  initial?.title        || '',
    body:   initial?.body         || '',
    tags:   initial?.tags?.join(', ') || '',
    pinned: initial?.pinned       || false,
  })
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  return (
    <form
      onSubmit={e => {
        e.preventDefault()
        onSubmit({ ...form, tags: form.tags.split(',').map(t => t.trim()).filter(Boolean) })
      }}
      className="flex flex-col gap-5"
    >
      <Field label="Title (optional)">
        <input className="nb-input" value={form.title} onChange={set('title')} placeholder="Note title…" />
      </Field>
      <Field label="Body">
        <textarea rows={5} className="nb-input resize-none" value={form.body} onChange={set('body')} placeholder="Write your note…" />
      </Field>
      <Field label="Tags (comma-separated)">
        <input className="nb-input" value={form.tags} onChange={set('tags')} placeholder="tech, meeting, follow-up" />
      </Field>
      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={form.pinned}
          onChange={e => setForm(f => ({ ...f, pinned: e.target.checked }))}
          className="w-4 h-4 nb-border accent-[var(--color-accent)]"
        />
        <span className="nb-label">Pin this note</span>
      </label>
      <Button type="submit" disabled={loading} className="w-full mt-1">
        {loading ? 'Saving…' : initial ? 'Update Note' : 'Create Note'}
      </Button>
    </form>
  )
}

const CREATE_TYPES = [
  { id: 'event', label: 'Event' },
  { id: 'note',  label: 'Note'  },
  { id: 'flyer', label: '🖼 Flyer' },
]

export default function CreateModal({ open, onClose, initialItem }) {
  const qc      = useQueryClient()
  const toast   = useToast()
  const [type,    setType]    = useState('event')
  const [loading, setLoading] = useState(false)

  const isEditing  = !!initialItem
  const editType   = isEditing ? (initialItem.needs_registration !== undefined ? 'event' : 'note') : type

  async function handleEventSubmit(form) {
    setLoading(true)
    try {
      isEditing
        ? await updateEvent(initialItem.id, { ...form, date: form.date || null })
        : await createEvent({ ...form, date: form.date || null })
      qc.invalidateQueries({ queryKey: ['events'] })
      toast(isEditing ? 'Event updated' : 'Event created', 'success')
      onClose()
    } catch (err) { toast(err.message, 'error') }
    finally { setLoading(false) }
  }

  async function handleNoteSubmit(form) {
    setLoading(true)
    try {
      isEditing ? await updateNote(initialItem.id, form) : await createNote(form)
      qc.invalidateQueries({ queryKey: ['notes'] })
      toast(isEditing ? 'Note updated' : 'Note saved', 'success')
      onClose()
    } catch (err) { toast(err.message, 'error') }
    finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEditing ? 'Edit Item' : 'New Item'}>
      {/* Type selector — only when creating */}
      {!isEditing && (
        <div className="grid grid-cols-3 gap-2">
          {CREATE_TYPES.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setType(id)}
              className={[
                'py-3 font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-widest nb-border transition-all duration-75',
                type === id
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)] nb-shadow-sm'
                  : 'bg-[var(--color-raised)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:nb-shadow-sm',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {editType === 'event' && (
        <EventForm initial={isEditing ? initialItem : null} onSubmit={handleEventSubmit} loading={loading} />
      )}
      {editType === 'note' && (
        <NoteForm initial={isEditing ? initialItem : null} onSubmit={handleNoteSubmit} loading={loading} />
      )}
      {!isEditing && type === 'flyer' && (
        <FlyerUpload onDone={onClose} />
      )}
    </Modal>
  )
}
