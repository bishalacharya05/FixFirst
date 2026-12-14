import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import type { Category, ReportDetail } from '../api/types'
import { MapPicker, type LatLng } from '../components/MapPicker'
import { ErrorState } from '../components/States'
import { prepareImage } from '../lib/image'
import { CATEGORIES, SEVERITY_LABELS } from '../lib/labels'

export function NewReportPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)

  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [location, setLocation] = useState<LatLng | null>(null)
  const [category, setCategory] = useState<Category | ''>('')
  const [severity, setSeverity] = useState(3)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [addressHint, setAddressHint] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  async function onPhotoChosen(file: File | undefined) {
    if (!file) return
    setPhotoError(null)
    setPreparing(true)
    try {
      const blob = await prepareImage(file)
      setPhoto(blob)
      setPreview(URL.createObjectURL(blob))
    } catch (e) {
      setPhoto(null)
      setPreview(null)
      setPhotoError((e as Error).message)
    } finally {
      setPreparing(false)
    }
  }

  const submit = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('photo', photo!, 'photo.jpg')
      fd.append('title', title.trim())
      fd.append('description', description.trim())
      fd.append('category', category)
      fd.append('severity', String(severity))
      fd.append('latitude', String(location!.lat))
      fd.append('longitude', String(location!.lng))
      if (addressHint.trim()) fd.append('address_hint', addressHint.trim())
      return api<ReportDetail>('/api/reports', { method: 'POST', form: fd })
    },
    onSuccess: (report) => {
      qc.invalidateQueries({ queryKey: ['reports'] })
      qc.setQueryData(['report', report.id], report)
      navigate(`/reports/${report.id}`, { replace: true, state: { justCreated: true } })
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const missing = [!photo && 'a photo', !location && 'the location on the map', !category && 'a category']
      .filter(Boolean)
      .join(', ')
    if (missing) {
      setFormError(`Please add ${missing}.`)
      return
    }
    setFormError(null)
    submit.mutate()
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Report a problem</h1>
      <p className="mt-1 text-sm text-slate-600">A photo, the exact spot and a short note help get it fixed faster.</p>

      <form onSubmit={onSubmit} className="mt-4 space-y-5" noValidate>
        {/* 1. Photo */}
        <section className="card space-y-3">
          <h2 className="font-semibold">1. Photo</h2>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="photo"
            onChange={(e) => void onPhotoChosen(e.target.files?.[0])}
          />
          {preview ? (
            <div className="space-y-2">
              <img src={preview} alt="Selected photo" className="max-h-72 w-full rounded-lg object-contain bg-slate-100" />
              <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>
                Change photo
              </button>
            </div>
          ) : (
            <label
              htmlFor="photo"
              className="flex h-40 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-slate-500 hover:border-brand-600 hover:text-brand-700"
            >
              <span className="text-3xl" aria-hidden="true">📷</span>
              <span className="text-sm font-medium">{preparing ? 'Preparing photo…' : 'Take or choose a photo'}</span>
              <span className="text-xs">JPEG, PNG or WebP · up to 5 MB</span>
            </label>
          )}
          {photoError && <p className="text-sm text-red-700">{photoError}</p>}
        </section>

        {/* 2. Location */}
        <section className="card space-y-3">
          <h2 className="font-semibold">2. Location</h2>
          <MapPicker value={location} onChange={setLocation} />
          <div>
            <label htmlFor="addr" className="label">
              Landmark or address <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input id="addr" className="input" maxLength={200} placeholder="e.g. Opposite Ratna Park gate"
              value={addressHint} onChange={(e) => setAddressHint(e.target.value)} />
          </div>
        </section>

        {/* 3. Details */}
        <section className="card space-y-4">
          <h2 className="font-semibold">3. Details</h2>
          <fieldset>
            <legend className="label">Category</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.map((c) => (
                <label key={c.value}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${category === c.value ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800' : 'border-slate-300 bg-white'}`}>
                  <input type="radio" name="category" value={c.value} className="sr-only"
                    checked={category === c.value} onChange={() => setCategory(c.value)} />
                  <span aria-hidden="true">{c.emoji}</span>
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="severity" className="label">
              Severity: <strong>{severity}</strong> · {SEVERITY_LABELS[severity]}
            </label>
            <input id="severity" type="range" min={1} max={5} step={1} value={severity}
              onChange={(e) => setSeverity(Number(e.target.value))} className="w-full accent-brand-700" />
            <div className="flex justify-between text-xs text-slate-500">
              <span>Minor</span>
              <span>Dangerous</span>
            </div>
          </div>

          <div>
            <label htmlFor="title" className="label">Title</label>
            <input id="title" className="input" required minLength={3} maxLength={120}
              placeholder="e.g. Deep pothole near the bus stop" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div>
            <label htmlFor="desc" className="label">
              Short note <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea id="desc" rows={3} maxLength={500} className="input py-2"
              placeholder="Anything that helps the crew find or fix it"
              value={description} onChange={(e) => setDescription(e.target.value)} />
            <p className="text-right text-xs text-slate-500">{description.length}/500</p>
          </div>
        </section>

        {formError && <ErrorState message={formError} />}
        {submit.isError && <ErrorState message={submit.error.message} />}

        <button type="submit" disabled={submit.isPending || preparing} className="btn-primary w-full sm:w-auto">
          {submit.isPending ? 'Sending report…' : 'Submit report'}
        </button>
      </form>
    </div>
  )
}
