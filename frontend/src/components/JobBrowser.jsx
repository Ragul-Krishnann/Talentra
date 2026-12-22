import Discovery from './Discovery'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, Search, SlidersHorizontal } from 'lucide-react'
import { Button, Checkbox, EmptyState, ErrorState, Pagination, Select, cn } from './ui'
import { DualRange, JobCard, JobCardSkeleton } from './JobParts'
import { get } from '../lib/api'
import { useAsync } from '../lib/hooks'
import { jobTypeLabel, workModeLabel } from '../lib/format'

const csv = (s) => (s ? s.split(',').filter(Boolean) : [])

/** Search bar styled as the white pill from the reference. */
export function SearchPill({ q, location, onChange, onSubmit, className }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit() }}
      className={cn('flex flex-col gap-2 rounded-[2rem] bg-white p-2 shadow-pop sm:flex-row sm:items-center sm:rounded-full', className)} role="search">
      <label className="flex flex-1 items-center gap-3 px-4 py-2 sm:py-0">
        <Search size={20} className="shrink-0 text-slate-400" />
        <span className="sr-only">Job title or keyword</span>
        <input value={q} onChange={(e) => onChange({ q: e.target.value })} placeholder="Job title, skill or company"
          className="h-10 w-full bg-transparent text-sm placeholder:text-slate-400 focus:outline-none" />
      </label>
      <span className="hidden h-8 w-px bg-line sm:block" />
      <label className="flex flex-1 items-center gap-3 border-t border-line px-4 py-2 sm:border-0 sm:py-0">
        <MapPin size={20} className="shrink-0 text-slate-400" />
        <span className="sr-only">City</span>
        <input value={location} onChange={(e) => onChange({ location: e.target.value })} placeholder="City or location"
          className="h-10 w-full bg-transparent text-sm placeholder:text-slate-400 focus:outline-none" />
      </label>
      <Button type="submit" size="lg" className="h-12 px-9 text-[15px]">Search</Button>
    </form>
  )
}

/** Search pill bound to the URL (?q=&location=), usable anywhere on a jobs page. */
export function UrlSearchPill({ className }) {
  const [params] = useSearchParams()
  // Remount when the URL's search terms change (e.g. "Clear search") so the inputs reset.
  return <UrlSearchPillInner key={`${params.get('q') || ''}|${params.get('location') || ''}`} className={className} />
}

function UrlSearchPillInner({ className }) {
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState({ q: params.get('q') || '', location: params.get('location') || '' })
  const submit = () => {
    const next = new URLSearchParams(params)
    ;['q', 'location'].forEach((k) => (draft[k].trim() ? next.set(k, draft[k].trim()) : next.delete(k)))
    next.delete('page')
    setParams(next, { replace: true })
  }
  return <SearchPill {...draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} onSubmit={submit} className={className} />
}

export default function JobBrowser({ basePath, title = 'Open jobs' }) {
  const [params, setParams] = useSearchParams()
  const [showFilters, setShowFilters] = useState(false)
  const meta = useAsync(() => get('/jobs/meta'), [])

  const types = csv(params.get('job_type'))
  const modes = csv(params.get('work_mode'))
  const skills = csv(params.get('skills'))
  const currency = params.get('currency') || ''
  const sort = params.get('sort') || 'recent'
  const sal = meta.data?.salary?.[currency]
  const salMin = params.get('salary_min'); const salMax = params.get('salary_max')

  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => { if (v == null || v === '' || (Array.isArray(v) && !v.length)) next.delete(k); else next.set(k, Array.isArray(v) ? v.join(',') : v) })
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }
  const toggle = (key, list, val, on) => update({ [key]: on ? [...list, val] : list.filter((x) => x !== val) })

  const query = params.toString()
  const jobs = useAsync(() => get('/jobs', Object.fromEntries(new URLSearchParams(query))), [query])
  const activeFilters = types.length + modes.length + skills.length + (currency ? 1 : 0)

  const step = useMemo(() => (sal ? Math.max(1, Math.round((sal.max - sal.min) / 100)) : 1), [sal])
  const lo = salMin != null ? Number(salMin) : sal?.min ?? 0
  const hi = salMax != null ? Number(salMax) : sal?.max ?? 0

  const Filters = (
    <div className="space-y-7">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Job type</h2>
        {(activeFilters > 0) && <button onClick={() => update({ job_type: null, work_mode: null, skills: null, currency: null, salary_min: null, salary_max: null })} className="text-xs font-medium text-rose-500 hover:underline">Clear all</button>}
      </div>
      <div className="-mt-5">
        {(meta.data?.job_types || []).map((t) => <Checkbox key={t} label={jobTypeLabel(t)} checked={types.includes(t)} onChange={(on) => toggle('job_type', types, t, on)} />)}
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Work mode</h2>
        {(meta.data?.work_modes || []).map((t) => <Checkbox key={t} label={workModeLabel(t)} checked={modes.includes(t)} onChange={(on) => toggle('work_mode', modes, t, on)} />)}
      </div>
      <div>
        <h2 className="mb-3 text-sm font-semibold">Salary range</h2>
        <Select aria-label="Currency" value={currency} onChange={(e) => update({ currency: e.target.value, salary_min: null, salary_max: null })} className="!h-10">
          <option value="">Any currency</option>
          {(meta.data?.currencies || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        {sal ? (
          <div className="mt-4">
            <DualRange min={Math.floor(sal.min)} max={Math.ceil(sal.max)} step={step} lo={lo} hi={hi}
              onChange={([a, b]) => update({ salary_min: a <= sal.min ? null : a, salary_max: b >= sal.max ? null : b })} />
            <div className="mt-2 flex justify-between text-xs font-medium text-text"><span>{Math.round(lo).toLocaleString()}</span><span>{Math.round(hi).toLocaleString()}</span></div>
          </div>
        ) : <p className="mt-2 text-xs text-muted">Pick a currency to filter by salary.</p>}
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">Skills</h2>
        <div className="max-h-64 overflow-y-auto pr-1">
          {(meta.data?.skills || []).map((s) => <Checkbox key={s.id} label={s.name} checked={skills.includes(String(s.id))} onChange={(on) => toggle('skills', skills, String(s.id), on)} />)}
        </div>
      </div>
    </div>
  )

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{params.get('q') || params.get('location') ? 'Search results' : title}</h2>
          {jobs.data && <p className="mt-0.5 text-sm text-muted">{jobs.data.pagination.total.toLocaleString()} open job{jobs.data.pagination.total === 1 ? '' : 's'}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="lg:hidden" icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)}>Filters{activeFilters ? ` (${activeFilters})` : ''}</Button>
          <Select aria-label="Sort jobs" value={sort} onChange={(e) => update({ sort: e.target.value === 'recent' ? null : e.target.value })} className="!h-10 !rounded-full !pl-4 min-w-44">
            <option value="recent">Most recent</option>
            <option value="salary_desc">Highest salary</option>
            <option value="closing_soon">Closing soon</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className={cn('lg:block', showFilters ? 'block rounded-card bg-white p-5 shadow-card' : 'hidden')}>{Filters}</aside>
        <section aria-live="polite" className="min-w-0">
          {jobs.loading && !jobs.data ? (
            <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <JobCardSkeleton key={i} />)}</div>
          ) : jobs.error && !jobs.data ? <ErrorState error={jobs.error} onRetry={jobs.reload} />
            : jobs.data.jobs.length === 0 ? (
              <div className="rounded-card bg-white shadow-card"><EmptyState icon={Search} title="No jobs match your search" message="Try a different keyword, widen the location or clear a few filters."
                action={activeFilters || params.get('q') || params.get('location') ? <Button variant="outline" onClick={() => setParams({}, { replace: true })}>Clear search and filters</Button> : null} /></div>
            ) : (
              <>
                <Discovery key={query} items={jobs.data.jobs} path={basePath} busy={jobs.loading}>
                <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2', jobs.loading && 'opacity-60 transition-opacity')}>
                  {jobs.data.jobs.map((j) => <JobCard key={j.id} job={j} to={`${basePath}/${j.id}`} />)}
                </div>
                </Discovery>
                <div className="mt-4 rounded-card bg-white shadow-card"><Pagination pagination={jobs.data.pagination} onPage={(p) => { update({ page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} /></div>
              </>
            )}
        </section>
      </div>
    </div>
  )
}
