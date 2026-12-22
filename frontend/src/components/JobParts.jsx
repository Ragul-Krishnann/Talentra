import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Briefcase, CalendarClock, Clock, MapPin, Users } from 'lucide-react'
import { Badge, Button, CompanyTile, Modal, StatusBadge, Textarea } from './ui'
import { daysLeft, formatDate, jobTypeLabel, salaryRange, timeAgo, workModeLabel } from '../lib/format'
import { post } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const TYPE_TONE = { permanent: 'purple', contract: 'blue', gig: 'orange', apprentice: 'teal', campus: 'green', consultant: 'slate' }
const MODE_TONE = { remote: 'orange', hybrid: 'green', onsite: 'blue' }

export function JobCard({ job, to }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col rounded-card bg-white p-5 shadow-card transition-shadow hover:shadow-[0_10px_30px_-10px_rgb(36_56_90/0.25)] focus-visible:outline-brand">
      <div className="flex items-start gap-3">
        <CompanyTile name={job.company_name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-text group-hover:text-brand-600">{job.title}</h3>
          <p className="mt-0.5 truncate text-xs text-muted">{job.company_name} • {job.applicants} applicant{job.applicants === 1 ? '' : 's'}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        <Badge tone={TYPE_TONE[job.job_type] || 'slate'}>{jobTypeLabel(job.job_type)}</Badge>
        {job.work_mode && <Badge tone={MODE_TONE[job.work_mode] || 'slate'}>{workModeLabel(job.work_mode)}</Badge>}
        {(job.skills || []).slice(0, 2).map((s) => <Badge key={s.id} tone="slate">{s.name}</Badge>)}
      </div>
      <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-muted">{job.summary}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs text-muted" style={{ marginTop: '1rem' }}>
        <span className="truncate text-[15px] font-semibold text-text">{salaryRange(job)}</span>
        <span className="flex shrink-0 items-center gap-1.5"><Clock size={13} />Posted {timeAgo(job.posted_at)}</span>
      </div>
    </Link>
  )
}

export function JobCardSkeleton() {
  return (
    <div className="rounded-card bg-white p-5 shadow-card">
      <div className="flex gap-3"><div className="h-12 w-12 animate-pulse rounded-xl bg-slate-200/70" /><div className="flex-1 space-y-2"><div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/70" /><div className="h-3 w-1/3 animate-pulse rounded bg-slate-200/70" /></div></div>
      <div className="mt-5 h-3 animate-pulse rounded bg-slate-200/70" /><div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-slate-200/70" />
    </div>
  )
}

export function DualRange({ min, max, lo, hi, step, onChange }) {
  const pct = (v) => ((v - min) / Math.max(1, max - min)) * 100
  return (
    <div className="dual-range" aria-label="Salary range">
      <div className="track" />
      <div className="fill" style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }} />
      <input type="range" min={min} max={max} step={step} value={lo} aria-label="Minimum salary"
        onChange={(e) => onChange([Math.min(+e.target.value, hi), hi])} />
      <input type="range" min={min} max={max} step={step} value={hi} aria-label="Maximum salary"
        onChange={(e) => onChange([lo, Math.max(+e.target.value, lo)])} />
    </div>
  )
}

/* ------------------------------------------------------------------ job detail */
export function JobDetailView({ job, backTo, backLabel = 'Back to jobs', onApplied }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [letter, setLetter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const left = daysLeft(job.closing_at)
  const app = job.application

  const submit = async () => {
    setBusy(true); setError('')
    try {
      await post('/candidate/applications', { job_id: job.id, cover_letter: letter })
      toast.success('Application submitted. Good luck!')
      setOpen(false)
      onApplied?.()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Link to={backTo} className="mb-4 inline-flex text-sm text-muted hover:text-text">← {backLabel}</Link>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="rounded-card bg-white p-6 shadow-card sm:p-8">
          <div className="flex items-start gap-4">
            <CompanyTile name={job.company_name} size={56} />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
              <p className="mt-1 text-sm text-muted">{job.company_name}{job.industry ? ` • ${job.industry}` : ''}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="purple">{jobTypeLabel(job.job_type)}</Badge>
            {job.work_mode && <Badge tone="green">{workModeLabel(job.work_mode)}</Badge>}
            {!job.is_live && <Badge tone="red">No longer accepting applications</Badge>}
          </div>
          <h2 className="mb-2 mt-8 text-base font-semibold">About the role</h2>
          <p className="whitespace-pre-line text-sm leading-7 text-slate-600">{job.description}</p>
          <h2 className="mb-3 mt-8 text-base font-semibold">Skills</h2>
          {job.skills?.length ? (
            <div className="flex flex-wrap gap-2">
              {job.skills.map((s) => <Badge key={s.id} tone={s.required ? 'blue' : 'slate'}>{s.name}{s.required ? '' : ' (nice to have)'}</Badge>)}
            </div>
          ) : <p className="text-sm text-muted">No specific skills listed.</p>}
        </div>

        <aside className="space-y-5">
          <div className="rounded-card bg-white p-6 shadow-card">
            <p className="text-xs text-muted">Salary</p>
            <p className="mt-1 text-xl font-semibold">{salaryRange(job)}</p>
            <dl className="mt-5 space-y-3.5 text-sm">
              <Row icon={MapPin} label="Location" value={job.location || 'Not specified'} />
              <Row icon={Briefcase} label="Type" value={jobTypeLabel(job.job_type)} />
              <Row icon={Users} label="Applicants" value={job.applicants} />
              <Row icon={CalendarClock} label="Apply by" value={job.closing_at ? `${formatDate(job.closing_at)}${left != null && left >= 0 ? ` (${left} day${left === 1 ? '' : 's'} left)` : ''}` : 'Open until filled'} />
            </dl>
            <div className="mt-6">
              {app ? (
                <div className="rounded-xl bg-brand-50 p-3 text-sm">
                  <p className="font-medium text-brand-600">You applied on {formatDate(app.applied_at)}</p>
                  <div className="mt-2"><StatusBadge status={app.status} /></div>
                </div>
              ) : !user ? (
                <Button className="w-full" size="lg" onClick={() => navigate('/login', { state: { from: `${window.location.pathname}` } })}>Sign in to apply</Button>
              ) : user.role !== 'candidate' ? (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">Only candidate accounts can apply for jobs.</p>
              ) : !job.is_live ? (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">This job is closed to new applications.</p>
              ) : (
                <Button className="w-full" size="lg" onClick={() => setOpen(true)}>Apply now</Button>
              )}
            </div>
          </div>
          <div className="rounded-card bg-white p-6 shadow-card">
            <p className="text-sm font-semibold">About {job.company_name}</p>
            <p className="mt-2 text-sm text-muted">{job.industry || 'Industry not listed'}{job.company_location ? ` • ${job.company_location}` : ''}</p>
            {job.company_website && <a href={job.company_website} target="_blank" rel="noopener noreferrer" className="mt-2 block truncate text-sm text-brand-600 hover:underline">{job.company_website}</a>}
            {job.verification_status === 'verified' && <Badge tone="green" className="mt-3">Verified employer</Badge>}
          </div>
        </aside>
      </div>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title={`Apply to ${job.title}`}
        footer={<><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button onClick={submit} loading={busy}>Submit application</Button></>}>
        <p className="mb-4 text-sm text-muted">Your Talentra profile is shared with {job.company_name}. A short cover letter is optional but helps.</p>
        <Textarea label="Cover letter (optional)" rows={7} value={letter} maxLength={5000} onChange={(e) => setLetter(e.target.value)} placeholder="Tell them why you’re a great fit…" />
        {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
      </Modal>
    </div>
  )
}
function Row({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <Icon size={16} className="mt-0.5 shrink-0 text-slate-400" />
      <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{value}</dd></div>
    </div>
  )
}
