import React, { useState } from 'react'
import Modal from '../../components/Modal.jsx'
import Button from '../../components/Button.jsx'
import { createEvent, updateEvent } from '../../api/events.js'
import { createNote, updateNote } from '../../api/notes.js'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast.jsx'
import FlyerUpload from '../capture/FlyerUpload.jsx'

function inputClass() {
  return [
    'w-full px-3 py-2',
    'bg-[var(--color-surface)] text-[var(--color-text)]',
    'border-[length:var(--border-width-default)] border-[color:var(--border-color)]',
    'shadow-[var(--shadow-sm)]',
    'font-[family-name:var(--font-body)] text-sm',
    'outline-none focus:shadow-[var(--shadow-md)] transition-all duration-75',
  ].join(' ')
}

function labelClass() {
  return 'font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text)]'
}

function EventForm({ initial, onSubmit, loading }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    date: initial?.date ? new Date(initial.date).toISOString().slice(0, 16) : '',
    location: initial?.location || '',
    registration_url: initial?.registration_url || '',
    description: initial?.description || '',
  })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(form) }} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Title *</label>
        <input className={inputClass()} value={form.title} onChange={set('title')} required />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Date & Time</label>
        <input type="datetime-local" className={inputClass()} value={form.date} onChange={set('date')} />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Location</label>
        <input className={inputClass()} value={form.location} onChange={set('location')} />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Registration URL</label>
        <input type="url" className={inputClass()} value={form.registration_url} onChange={set('registration_url')} />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Description</label>
        <textarea rows={3} className={inputClass()} value={form.description} onChange={set('description')} />
      </div>
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? 'Saving…' : initial ? 'Update Event' : 'Create Event'}
      </Button>
    </form>
  )
}

function NoteForm({ initial, onSubmit, loading }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    body: initial?.body || '',
    tags: initial?.tags?.join(', ') || '',
    pinned: initial?.pinned || false,
  })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit({ ...form, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) }) }} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Title (optional)</label>
        <input className={inputClass()} value={form.title} onChange={set('title')} />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Body</label>
        <textarea rows={5} className={inputClass()} value={form.body} onChange={set('body')} />
      </div>
      <div className="flex flex-col gap-1">
        <label className={labelClass()}>Tags (comma-separated)</label>
        <input className={inputClass()} value={form.tags} onChange={set('tags')} placeholder="tech, meeting, follow-up" />
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={form.pinned} onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))} className="w-4 h-4 border-2 border-[var(--border-color)] rounded-none" />
        <span className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text)]">Pin this note</span>
      </label>
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? 'Saving…' : initial ? 'Update Note' : 'Create Note'}
      </Button>
    </form>
  )
}

const CREATE_TYPES = ['event', 'note', 'flyer']

export default function CreateModal({ open, onClose, initialItem }) {
  const qc = useQueryClient()
  const toast = useToast()

  // When editing, derive type from the item shape; when creating, default to 'event'
  const deriveType = () => {
    if (!initialItem) return 'event'
    return initialItem.needs_registration !== undefined ? 'event' : 'note'
  }

  const [type, setType] = useState(deriveType)
  const [loading, setLoading] = useState(false)
  const isEditing = !!initialItem

  async function handleEventSubmit(form) {
    setLoading(true)
    try {
      if (isEditing) {
        await updateEvent(initialItem.id, { ...form, date: form.date || null })
      } else {
        await createEvent({ ...form, date: form.date || null })
      }
      qc.invalidateQueries({ queryKey: ['events'] })
      toast(isEditing ? 'Event updated!' : 'Event created!', 'success')
      onClose()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleNoteSubmit(form) {
    setLoading(true)
    try {
      if (isEditing) {
        await updateNote(initialItem.id, form)
      } else {
        await createNote(form)
      }
      qc.invalidateQueries({ queryKey: ['notes'] })
      toast(isEditing ? 'Note updated!' : 'Note created!', 'success')
      onClose()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  // Resolve which form to show when editing (flyer tab not shown in edit mode)
  const editType = isEditing ? deriveType() : type

  return (
    <Modal open={open} onClose={onClose} title={isEditing ? 'Edit Item' : 'New Item'}>
      {/* Type selector — only shown when creating */}
      {!isEditing && (
        <div className="flex gap-2 mb-4">
          {CREATE_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={[
                'flex-1 py-2 font-[family-name:var(--font-mono)] text-xs uppercase font-bold',
                'border-[2px] border-[var(--border-color)] transition-colors',
                type === t
                  ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text)]',
              ].join(' ')}
            >
              {t === 'flyer' ? '🖼 Flyer' : t}
            </button>
          ))}
        </div>
      )}

      {/* Form content */}
      {(isEditing ? editType : type) === 'event' && (
        <EventForm
          initial={isEditing ? initialItem : null}
          onSubmit={handleEventSubmit}
          loading={loading}
        />
      )}
      {(isEditing ? editType : type) === 'note' && (
        <NoteForm
          initial={isEditing ? initialItem : null}
          onSubmit={handleNoteSubmit}
          loading={loading}
        />
      )}
      {!isEditing && type === 'flyer' && (
        <FlyerUpload onDone={onClose} />
      )}
    </Modal>
  )
}
