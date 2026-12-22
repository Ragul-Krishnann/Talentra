import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Checkbox, Async, Input, PageHeader, Select, Textarea } from '../../components/ui'
import { get, post, put } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { JOB_TYPE_LABEL, WORK_MODE_LABEL, toInputDateTime } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

const BLANK = { title: '', description: '', job_type: 'permanent', location: '', work_mode: '', min_salary: '', max_salary: '', currency: 'INR', closing_at: '', skills: [] }

function Form({ job, skills }) {
  const toast = useToast()
  const navigate = useNavigate()
  const editing = !!job
  const [f, setF] = useState(job ? { ...BLANK, ...job, work_mode: job.work_mode || '', min_salary: job.min_salary ?? '', max_salary: job.max_salary ?? '', closing_at: toInputDateTime(job.closing_at), skills: (job.skills || []).map((s) => ({ skill_id: s.id, is_required: s.required })) } : BLANK)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const selected = new Map(f.skills.map((s) => [s.skill_id, s.is_required]))
  const toggleSkill = (id, on) => setF({ ...f, skills: on ? [...f.skills, { skill_id: id, is_required: true }] : f.skills.filter((s) => s.skill_id !== id) })

  const submit = async (publish) => {
    setBusy(publish ? 'publish' : 'save'); setErrors({})
    const body = {
      title: f.title, description: f.description, job_type: f.job_type, location: f.location, work_mode: f.work_mode || null,
      min_salary: f.min_salary === '' ? null : f.min_salary, max_salary: f.max_salary === '' ? null : f.max_salary,
      currency: f.currency, closing_at: f.closing_at ? new Date(f.closing_at).toISOString() : null, skills: f.skills,
    }
    try {
      if (editing) { await put(`/employer/jobs/${job.id}`, body); toast.success('Job updated.') }
      else { await post('/employer/jobs', { ...body, publish }); toast.success(publish ? 'Job published.' : 'Draft saved.') }
      navigate('/employer/jobs')
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(e.message) } finally { setBusy('') }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(false) }} noValidate>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="grid gap-4 p-6 sm:grid-cols-2">
          <Input label="Job title" required containerClass="sm:col-span-2" value={f.title} onChange={set('title')} error={errors.title} />
          <Textarea label="Description" required containerClass="sm:col-span-2" rows={10} value={f.description} onChange={set('description')} error={errors.description} hint="Describe the role, responsibilities and what success looks like." />
          <Select label="Job type" required value={f.job_type} onChange={set('job_type')} error={errors.job_type}>{Object.entries(JOB_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Select label="Work mode" value={f.work_mode} onChange={set('work_mode')} error={errors.work_mode}><option value="">Not specified</option>{Object.entries(WORK_MODE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Input label="Location" value={f.location || ''} onChange={set('location')} error={errors.location} />
          <Input label="Closing date" type="datetime-local" value={f.closing_at} onChange={set('closing_at')} error={errors.closing_at} />
          <Input label="Minimum salary" type="number" min="0" value={f.min_salary} onChange={set('min_salary')} error={errors.min_salary} />
          <Input label="Maximum salary" type="number" min="0" value={f.max_salary} onChange={set('max_salary')} error={errors.max_salary} />
          <Select label="Currency" value={f.currency} onChange={set('currency')} error={errors.currency}>{['INR', 'USD', 'EUR'].map((c) => <option key={c}>{c}</option>)}</Select>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Required skills</h2>
            <p className="mb-2 text-xs text-muted">Candidates are matched on these.</p>
            {errors.skills && <p className="text-xs text-rose-600">{errors.skills}</p>}
            <div className="max-h-72 overflow-y-auto">{skills.map((s) => <Checkbox key={s.id} label={s.name} checked={selected.has(s.id)} onChange={(on) => toggleSkill(s.id, on)} />)}</div>
          </Card>
          <Card className="space-y-2 p-5">
            {editing ? <Button type="submit" className="w-full" loading={busy === 'save'}>Save changes</Button> : (
              <>
                <Button type="button" className="w-full" loading={busy === 'publish'} disabled={!!busy} onClick={() => submit(true)}>Publish job</Button>
                <Button type="submit" variant="outline" className="w-full" loading={busy === 'save'} disabled={!!busy}>Save as draft</Button>
              </>)}
            <Button type="button" variant="ghost" className="w-full" onClick={() => navigate('/employer/jobs')}>Cancel</Button>
          </Card>
        </div>
      </div>
    </form>
  )
}

export default function EmployerJobForm() {
  const { id } = useParams()
  useTitle(id ? 'Edit job' : 'Post a job')
  const state = useAsync(async () => {
    const [skills, job] = await Promise.all([get('/skills'), id ? get(`/employer/jobs/${id}`) : null])
    return { skills: skills.skills, job: job?.job || null }
  }, [id])
  return (
    <>
      <PageHeader title={id ? 'Edit job' : 'Post a job'} subtitle={id ? 'Changes go live immediately for open jobs.' : 'Save a draft, or publish to start receiving applications.'} />
      <Async state={state}>{(d) => <Form key={id || 'new'} job={d.job} skills={d.skills} />}</Async>
    </>
  )
}
