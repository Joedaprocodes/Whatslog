import React, { useState, useRef } from 'react'
import { Upload, ArrowLeft, CheckCircle } from 'lucide-react'
import { uploadFlyer, confirmFlyer } from '../../api/capture.js'
import { useQueryClient } from '@tanstack/react-query'
import { useToast }       from '../../components/Toast.jsx'
import Button             from '../../components/Button.jsx'
import Spinner            from '../../components/Spinner.jsx'

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="nb-label">{label}</label>
      {children}
    </div>
  )
}

export default function FlyerUpload({ onDone }) {
  const qc      = useQueryClient()
  const toast   = useToast()
  const fileRef = useRef(null)
  const [step,     setStep]     = useState('pick')
  const [imageUrl, setImageUrl] = useState(null)
  const [form,     setForm]     = useState({})

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setImageUrl(URL.createObjectURL(file))
    setStep('extracting')
    try {
      const result = await uploadFlyer(file)
      setForm({
        title:            result.title            || '',
        date:             result.date ? new Date(result.date).toISOString().slice(0,16) : '',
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

  if (step === 'pick')   return (
    <div className="flex flex-col gap-4">
      <div
        onClick={() => fileRef.current?.click()}
        className="flex flex-col items-center gap-4 py-14 px-4 nb-border border-dashed bg-[var(--color-raised)] cursor-pointer hover:bg-[var(--color-surface)] transition-colors"
      >
        <div className="w-14 h-14 flex items-center justify-center bg-[var(--color-accent)] nb-border nb-shadow-md">
          <Upload size={26} className="text-black" />
        </div>
        <div className="text-center">
          <p className="font-[family-name:var(--font-display)] font-black text-base text-[var(--color-text)] uppercase">
            Tap to upload flyer
          </p>
          <p className="font-[family-name:var(--font-body)] text-xs text-[var(--color-text-muted)] mt-1.5">
            JPG, PNG or WEBP · AI extracts event details
          </p>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  )

  if (step === 'extracting') return (
    <div className="flex flex-col items-center gap-4 py-16">
      <Spinner size="lg" />
      <p className="font-[family-name:var(--font-heading)] font-bold text-sm uppercase text-[var(--color-text-muted)]">
        Extracting details…
      </p>
    </div>
  )

  return (
    <form onSubmit={handleConfirm} className="flex flex-col gap-5">
      {imageUrl && (
        <img src={imageUrl} alt="Flyer preview" className="w-full max-h-48 object-contain nb-border nb-shadow-sm bg-[var(--color-surface)]" />
      )}
      <div className="px-3 py-2.5 bg-[var(--color-green)] nb-border flex items-center gap-2 text-black">
        <CheckCircle size={14} className="shrink-0" />
        <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold uppercase tracking-wide">
          Extraction complete — review before saving
        </span>
      </div>
      <Field label="Title *">
        <input className="nb-input" value={form.title} onChange={set('title')} required />
      </Field>
      <Field label="Date & Time">
        <input type="datetime-local" className="nb-input" value={form.date} onChange={set('date')} />
      </Field>
      <Field label="Location">
        <input className="nb-input" value={form.location} onChange={set('location')} />
      </Field>
      <Field label="Registration URL">
        <input type="url" className="nb-input" value={form.registration_url} onChange={set('registration_url')} />
      </Field>
      <Field label="Description">
        <textarea rows={3} className="nb-input resize-none" value={form.description} onChange={set('description')} />
      </Field>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" icon={<ArrowLeft size={14} />} onClick={() => { setStep('pick'); setImageUrl(null) }}>
          Back
        </Button>
        <Button type="submit" disabled={step === 'saving'} className="flex-1">
          {step === 'saving' ? 'Saving…' : 'Confirm & Save'}
        </Button>
      </div>
    </form>
  )
}
