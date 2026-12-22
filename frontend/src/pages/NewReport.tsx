import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, ApiError } from '../api/client'
import type { AISuggestion, AnalyzeResponse, Category, DuplicateReport, ReportDetail } from '../api/types'
import { DuplicatePanel } from '../components/DuplicatePanel'
import { MapPicker, type LatLng } from '../components/MapPicker'
import { Camera, CircleAlert, ImagePlus, MapPin, RefreshCw, Send, Sparkles, type LucideIcon } from 'lucide-react'
import { ErrorState, Notice } from '../components/States'
import { CategoryIcon, PageHeader } from '../components/ui'
import { prepareImage } from '../lib/image'
import { CATEGORIES, SEVERITY_LABELS } from '../lib/labels'

function Step({ n, icon: Icon, title, done }: { n: number; icon: LucideIcon; title: string; done: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`flex size-9 items-center justify-center rounded-full text-sm font-semibold ${done ? 'bg-brand-600 text-white' : 'ink'}`}>
        {n}
      </span>
      <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
      <Icon className="ml-auto size-5 text-slate-300" strokeWidth={1.75} aria-hidden="true" />
    </div>
  )
}

export function NewReportPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  // The landing page's quick-report card can pass ?category=…&address=… to start the form.
  const [params] = useSearchParams()
  const preset = CATEGORIES.find((c) => c.value === params.get('category'))?.value

  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [location, setLocation] = useState<LatLng | null>(null)
  const [category, setCategory] = useState<Category | ''>(preset ?? '')
  const [severity, setSeverity] = useState(3)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [addressHint, setAddressHint] = useState(() => params.get('address')?.slice(0, 200) ?? '')
  const [formError, setFormError] = useState<string | null>(null)

  // Duplicate check: same category within 100 m, re-run when category or pin changes.
  const [confirmedDifferent, setConfirmedDifferent] = useState(false)
  // Duplicates the server returned with a 409, valid only for the category + pin they were found for.
  const [serverDupState, setServerDups] = useState<{ key: string; list: DuplicateReport[] } | null>(null)
  const dupKey = category && location ? [category, location.lat.toFixed(5), location.lng.toFixed(5)] : null
  const dupQuery = useQuery({
    queryKey: ['duplicates', ...(dupKey ?? [])],
    queryFn: () =>
      api<DuplicateReport[]>(
        `/api/reports/duplicates?${new URLSearchParams({ category, latitude: String(location!.lat), longitude: String(location!.lng) })}`,
      ),
    enabled: dupKey !== null,
    staleTime: 30_000,
  })
  const dupKeyStr = dupKey?.join('|') ?? ''
  const serverDups = serverDupState?.key === dupKeyStr ? serverDupState.list : null
  const duplicates = serverDups ?? dupQuery.data ?? []

  // AI suggestion: fills only fields the user hasn't touched; never blocks the form.
  type AIState = { status: 'idle' | 'loading' | 'done' | 'failed'; suggestion?: AISuggestion; message?: string }
  const [ai, setAi] = useState<AIState>({ status: 'idle' })
  const touched = useRef<Set<'category' | 'severity' | 'title'>>(new Set(preset ? ['category'] : []))
  const analyzeSeq = useRef(0)

  async function runAnalyze(blob: Blob) {
    const seq = ++analyzeSeq.current
    setAi({ status: 'loading' })
    try {
      const fd = new FormData()
      fd.append('photo', blob, 'photo.jpg')
      const res = await api<AnalyzeResponse>('/api/ai/analyze', { method: 'POST', form: fd })
      if (seq !== analyzeSeq.current) return // a newer photo was chosen meanwhile
      if (!res.suggestion) {
        setAi({ status: 'failed', message: res.message ?? 'No AI suggestion. Please fill in the details.' })
        return
      }
      const s = res.suggestion
      if (!touched.current.has('category')) setCategory(s.category)
      if (!touched.current.has('severity')) setSeverity(s.severity)
      if (!touched.current.has('title')) setTitle(s.title)
      setAi({ status: 'done', suggestion: s })
    } catch (e) {
      if (seq !== analyzeSeq.current) return
      setAi({ status: 'failed', message: `${(e as Error).message} You can fill in the details yourself.` })
    }
  }

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  async function onPhotoChosen(file: File | undefined) {
    if (!file) return
    setPhotoError(null)
    setPreparing(true)
    try {
      const blob = await prepareImage(file)
      setPhoto(blob)
      setPreview(URL.createObjectURL(blob))
      void runAnalyze(blob)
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
      if (ai.suggestion) fd.append('ai_suggestion', JSON.stringify(ai.suggestion))
      fd.append('force', confirmedDifferent ? 'true' : 'false')
      return api<ReportDetail>('/api/reports', { method: 'POST', form: fd })
    },
    onSuccess: (report) => {
      qc.invalidateQueries({ queryKey: ['reports'] })
      navigate(`/reports/${report.id}`, { replace: true, state: { justCreated: true } })
    },
    onError: (err) => {
      // The server re-checks duplicates; show its list if one appeared meanwhile.
      const detail = err instanceof ApiError && err.status === 409 ? (err.body as { detail?: { duplicates?: DuplicateReport[] } })?.detail : null
      if (detail?.duplicates?.length) {
        setServerDups({ key: dupKeyStr, list: detail.duplicates })
        setConfirmedDifferent(false)
      }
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
    if (duplicates.length > 0 && !confirmedDifferent) {
      setFormError('A similar report is open nearby. Support it, or tick "My report is a different problem".')
      return
    }
    setFormError(null)
    submit.mutate()
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ to: '/feed', label: 'Back to the feed' }}
        title="Report a problem"
        description="A photo, the exact spot and a short note help get it fixed faster. It takes under a minute."
      />

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {/* 1. Photo */}
        <section className="card space-y-4">
          <Step n={1} icon={Camera} title="Photo" done={!!photo} />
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
              <img src={preview} alt="Selected photo" className="max-h-80 w-full rounded-2xl bg-field object-contain" />
              <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Change photo
              </button>
            </div>
          ) : (
            <label
              htmlFor="photo"
              className="flex h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-field text-slate-500 transition hover:border-brand-400 hover:bg-brand-25 hover:text-brand-700"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-white shadow-sm" aria-hidden="true">
                <ImagePlus className="size-6" strokeWidth={1.75} />
              </span>
              <span className="text-sm font-semibold">{preparing ? 'Preparing photo…' : 'Take or choose a photo'}</span>
              <span className="text-xs">JPEG, PNG or WebP · up to 5 MB</span>
            </label>
          )}
          {photoError && <p className="text-sm text-red-700">{photoError}</p>}
        </section>

        {/* 2. Location */}
        <section className="card space-y-4">
          <Step n={2} icon={MapPin} title="Location" done={!!location} />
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
        <section className="card space-y-5">
          <Step n={3} icon={Sparkles} title="Details" done={!!category && title.trim().length >= 3} />
          {ai.status === 'loading' && (
            <p role="status" className="flex items-center gap-3 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900">
              <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-violet-300 border-t-violet-700" aria-hidden="true" />
              Looking at your photo to suggest details… you can keep filling in the form.
            </p>
          )}
          {ai.status === 'done' && (
            <Notice tone="ai" icon={Sparkles}>
              AI suggested the category, severity and title. <strong>Please check them</strong> and change anything
              that's wrong.
            </Notice>
          )}
          {ai.status === 'failed' && (
            <p role="status" className="flex items-start gap-3 rounded-2xl bg-field px-4 py-3 text-sm text-slate-700">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {ai.message}
            </p>
          )}
          <fieldset>
            <legend className="label">Category</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.map((c) => (
                <label key={c.value}
                  className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-2xl px-4 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 ${category === c.value ? 'bg-brand-50 font-semibold text-brand-800 shadow-[inset_0_0_0_1.5px_var(--color-brand-500)]' : 'bg-field text-slate-700 hover:bg-field-hover'}`}>
                  <input type="radio" name="category" value={c.value} className="sr-only"
                    checked={category === c.value} onChange={() => { touched.current.add('category'); setCategory(c.value) }} />
                  <CategoryIcon category={c.value} className="size-5" />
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
              onChange={(e) => { touched.current.add('severity'); setSeverity(Number(e.target.value)) }} className="w-full accent-brand-600" />
            <div className="flex justify-between text-xs text-slate-500">
              <span>Minor</span>
              <span>Dangerous</span>
            </div>
          </div>

          <div>
            <label htmlFor="title" className="label">Title</label>
            <input id="title" className="input" required minLength={3} maxLength={120}
              placeholder="e.g. Deep pothole near the bus stop" value={title} onChange={(e) => { touched.current.add('title'); setTitle(e.target.value) }} />
          </div>

          <div>
            <label htmlFor="desc" className="label">
              Short note <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea id="desc" rows={3} maxLength={500} className="input py-3"
              placeholder="Anything that helps the crew find or fix it"
              value={description} onChange={(e) => setDescription(e.target.value)} />
            <p className="text-right text-xs text-slate-500">{description.length}/500</p>
          </div>
        </section>

        {duplicates.length > 0 && (
          <DuplicatePanel duplicates={duplicates} confirmedDifferent={confirmedDifferent}
            onConfirmDifferent={setConfirmedDifferent} />
        )}

        {formError && <ErrorState message={formError} />}
        {submit.isError && !serverDups && <ErrorState message={submit.error.message} />}

        <div className="card flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">Your report is public. Don't include faces or number plates in the photo.</p>
          <button type="submit" disabled={submit.isPending || preparing} className="btn-primary w-full sm:w-auto">
            <Send className="size-4" aria-hidden="true" />
            {submit.isPending ? 'Sending report…' : 'Submit report'}
          </button>
        </div>
      </form>
    </div>
  )
}
