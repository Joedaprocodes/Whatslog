import React, { useState, useRef } from 'react'
import { uploadFlyer, confirmFlyer } from '../../api/capture.js'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast.jsx'
import Button from '../../components/Button.jsx'
import Card from '../../components/Card.jsx'
import Spinner from '../../components/Spinner.jsx'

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

export default function FlyerUpload({ onDone }) {
  const qc = useQueryClient()
  const toast = useToast()
  const fileRef = useRef(null)

  const [step, setStep] = useState('pick')   // 'pick' | 'extracting' | 'preview' | 'saving'
  const [preview, setPreview] = useState(null)
  const [form, setForm] = useState({})
  const [imageUrl, setImageUrl] = useState(null)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setImageUrl(URL.createObjectURL(file))
    setStep('extracting')
    try {
      const result = await uploadFlyer(file)
      setPreview(result)
      setForm({
        title:            result.title            || '',
        date:             result.date ? new Date(result.date).toISOString().slice(0, 16) : '',
        location:         result.location         || '',
        registration_url: result.registration_url || '',
        description:      result.description      || '',
      })
      setStep('preview')
    } catch (err) {
      toast(err.message || 'Extraction failed', 'error')
      setStep('pick')
    }
  }

  async function handleConfirm(e) {
    e.preventDefault()
    setStep('saving')
    try {
      await confirmFlyer({ ...form, date: form.date || null })
      qc.invalidateQueries({ queryKey: ['events'] })
      toast('Event saved from flyer!', 'success')
      onDone?.()
    } catch (err) {
      toast(err.message, 'error')
      setStep('preview')
    }
  }

  if (step === 'pick') {
    return (
      <div className="flex flex-col gap-4">
        <div
          onClick={() => fileRef.current?.click()}
          className={[
            'flex flex-col items-center justify-center gap-3 py-12',
            'border-[length:var(--border-width-thick)] border-dashed border-[color:var(--border-color)]',
            'bg-[var(--color-surface)]',
            'cursor-pointer',
            'hover:bg-[var(--color-accent)]/10 transition-colors',
          ].join(' ')}
        >
          <span className="text-4xl">🖼️</span>
          <p className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">
            Tap to upload flyer
          </p>
          <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)]">
            JPG, PNG, WEBP supported
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    )
  }

  if (step === 'extracting') {
    return (
      <div className="flex flex-col items-center gap-4 py-12">
        <Spinner size="lg" />
        <p className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text)]">
          Extracting event details…
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleConfirm} className="flex flex-col gap-4">
      {/* Image preview */}
      {imageUrl && (
        <img
          src={imageUrl}
          alt="Flyer preview"
          className="w-full max-h-48 object-contain border-[3px] border-[var(--border-color)]"
        />
      )}

      <p className="font-[family-name:var(--font-mono)] text-xs uppercase font-bold text-[var(--color-text-muted)]">
        Review extracted details
      </p>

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

      <div className="flex gap-2">
        <Button type="button" variant="ghost" onClick={() => { setStep('pick'); setImageUrl(null) }}>
          ← Back
        </Button>
        <Button type="submit" disabled={step === 'saving'} className="flex-1">
          {step === 'saving' ? 'Saving…' : 'Confirm & Save'}
        </Button>
      </div>
    </form>
  )
}
