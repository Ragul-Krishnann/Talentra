import { useState } from 'react'
import { GraduationCap, Pencil, Plus, Trash2, Wrench, Briefcase } from 'lucide-react'
import { Async, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select, Tabs, Textarea } from '../../components/ui'
import { del, get, post, put } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDate, titleCase, toInputDate } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function CandidateProfile() {
  useTitle('My profile')
  const [tab, setTab] = useState('personal')
  const state = useAsync(() => get('/candidate/profile'), [])
  return (
    <>
      <PageHeader title="My profile" subtitle="Employers and recruiters see this when you apply." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[
        { value: 'personal', label: 'Personal details' }, { value: 'education', label: 'Education' },
        { value: 'experience', label: 'Experience' }, { value: 'skills', label: 'Skills' }]} /></div>
      <Async state={state}>
        {(d) => (
          <>
            {tab === 'personal' && <Personal p={d.profile} done={d.completeness} reload={state.reload} />}
            {tab === 'education' && <Education items={d.profile.education} reload={state.reload} />}
            {tab === 'experience' && <Experience items={d.profile.experience} reload={state.reload} />}
            {tab === 'skills' && <Skills items={d.profile.skills} reload={state.reload} />}
          </>
        )}
      </Async>
    </>
  )
}

function Personal({ p, done, reload }) {
  const toast = useToast()
  const [f, setF] = useState(p)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      await put('/candidate/profile', { first_name: f.first_name, last_name: f.last_name, phone: f.phone, location: f.location, summary: f.summary })
      toast.success('Profile saved.'); reload()
    } catch (err) { setErrors(err.fieldErrors || {}); toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card>
        <form onSubmit={save} className="grid gap-4 p-6 sm:grid-cols-2" noValidate>
          <Input label="First name" required value={f.first_name || ''} onChange={set('first_name')} error={errors.first_name} />
          <Input label="Last name" value={f.last_name || ''} onChange={set('last_name')} error={errors.last_name} />
          <Input label="Email" value={f.email || ''} disabled hint="Your sign-in email can’t be changed here." />
          <Input label="Phone" type="tel" value={f.phone || ''} onChange={set('phone')} error={errors.phone} />
          <Input label="Location" containerClass="sm:col-span-2" value={f.location || ''} onChange={set('location')} error={errors.location} />
          <Textarea label="Professional summary" containerClass="sm:col-span-2" rows={6} value={f.summary || ''} onChange={set('summary')} error={errors.summary} />
          <div className="sm:col-span-2"><Button type="submit" loading={busy}>Save changes</Button></div>
        </form>
      </Card>
      <Card className="h-fit p-5">
        <h2 className="text-[15px] font-semibold">Profile strength: {done.percent}%</h2>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${done.percent}%` }} /></div>
        {done.missing.length ? <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted">{done.missing.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="mt-4 text-sm text-emerald-700">Everything is filled in.</p>}
      </Card>
    </div>
  )
}

/** Generic list + add/edit modal used by education and experience. */
function RecordSection({ title, icon: Icon, items, empty, fields, endpoint, render, reload, blank }) {
  const toast = useToast()
  const [edit, setEdit] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(null)
  const open = (item) => { setErrors({}); setEdit(item ? { ...item, start_date: toInputDate(item.start_date), end_date: toInputDate(item.end_date) } : { ...blank }) }
  const save = async () => {
    setBusy(true); setErrors({})
    const body = Object.fromEntries(fields.map(([k]) => [k, edit[k] === '' ? null : edit[k]]))
    try {
      edit.id ? await put(`/candidate/${endpoint}/${edit.id}`, body) : await post(`/candidate/${endpoint}`, body)
      toast.success('Saved.'); setEdit(null); reload()
    } catch (e) { setErrors(e.fieldErrors || {}); if (!Object.keys(e.fieldErrors || {}).length) toast.error(e.message) } finally { setBusy(false) }
  }
  const remove = async () => {
    setBusy(true)
    try { await del(`/candidate/${endpoint}/${removing.id}`); toast.success('Removed.'); setRemoving(null); reload() } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <Card>
      <CardHeader title={title} action={<Button size="sm" icon={Plus} onClick={() => open(null)}>Add</Button>} />
      {items.length === 0 ? <EmptyState icon={Icon} title={empty.title} message={empty.message} action={<Button onClick={() => open(null)}>Add {title.toLowerCase()}</Button>} /> : (
        <ul className="divide-y divide-line">
          {items.map((it) => (
            <li key={it.id} className="flex items-start gap-4 px-5 py-4">
              <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon size={18} /></span>
              <div className="min-w-0 flex-1">{render(it)}</div>
              <div className="flex shrink-0 gap-1">
                <button onClick={() => open(it)} aria-label="Edit" className="rounded-full p-2 text-muted hover:bg-slate-100"><Pencil size={16} /></button>
                <button onClick={() => setRemoving(it)} aria-label="Delete" className="rounded-full p-2 text-muted hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`${edit?.id ? 'Edit' : 'Add'} ${title.toLowerCase()}`}
        footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(([k, label, type, span, req]) => type === 'textarea'
            ? <Textarea key={k} label={label} containerClass="sm:col-span-2" value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} error={errors[k]} />
            : <Input key={k} label={label} type={type || 'text'} required={req} containerClass={span ? 'sm:col-span-2' : ''} value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} error={errors[k]} />)}
        </div>}
      </Modal>
      <ConfirmDialog open={!!removing} danger loading={busy} title="Remove this entry?" confirmLabel="Remove" message="This can’t be undone." onConfirm={remove} onClose={() => setRemoving(null)} />
    </Card>
  )
}

const range = (a, b) => `${a ? formatDate(a) : '?'} – ${b ? formatDate(b) : 'Present'}`

function Education({ items, reload }) {
  return <RecordSection title="Education" icon={GraduationCap} items={items} reload={reload} endpoint="education"
    blank={{ institution_name: '', degree: '', field_of_study: '', start_date: '', end_date: '', grade: '' }}
    empty={{ title: 'No education added', message: 'Add your degrees and courses.' }}
    fields={[['institution_name', 'Institution', 'text', true, true], ['degree', 'Degree'], ['field_of_study', 'Field of study'], ['start_date', 'Start date', 'date'], ['end_date', 'End date', 'date'], ['grade', 'Grade']]}
    render={(e) => <><p className="font-medium">{e.institution_name}</p><p className="text-sm text-muted">{[e.degree, e.field_of_study].filter(Boolean).join(', ') || 'Course details not provided'}</p><p className="mt-0.5 text-xs text-muted">{range(e.start_date, e.end_date)}{e.grade ? ` • Grade ${e.grade}` : ''}</p></>} />
}
function Experience({ items, reload }) {
  return <RecordSection title="Experience" icon={Briefcase} items={items} reload={reload} endpoint="experience"
    blank={{ company_name: '', job_title: '', employment_type: '', start_date: '', end_date: '', description: '' }}
    empty={{ title: 'No experience added', message: 'Add the roles you have held.' }}
    fields={[['job_title', 'Job title', 'text', false, true], ['company_name', 'Company', 'text', false, true], ['employment_type', 'Employment type'], ['start_date', 'Start date', 'date'], ['end_date', 'End date', 'date'], ['description', 'Description', 'textarea']]}
    render={(e) => <><p className="font-medium">{e.job_title}</p><p className="text-sm text-muted">{e.company_name}{e.employment_type ? ` • ${titleCase(e.employment_type)}` : ''}</p><p className="mt-0.5 text-xs text-muted">{range(e.start_date, e.end_date)}</p>{e.description && <p className="mt-2 line-clamp-3 text-sm text-slate-600">{e.description}</p>}</>} />
}

function Skills({ items, reload }) {
  const toast = useToast()
  const catalog = useAsync(() => get('/skills'), [])
  const [f, setF] = useState({ skill_id: '', proficiency_level: 'intermediate', years_of_experience: '' })
  const [busy, setBusy] = useState(false)
  const have = new Set(items.map((s) => s.skill_id))
  const add = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      await post('/candidate/skills', { skill_id: Number(f.skill_id), proficiency_level: f.proficiency_level, years_of_experience: f.years_of_experience === '' ? null : f.years_of_experience })
      toast.success('Skill saved.'); setF({ ...f, skill_id: '', years_of_experience: '' }); reload()
    } catch (err) { toast.error(err.fieldErrors?.years_of_experience || err.message) } finally { setBusy(false) }
  }
  const remove = async (s) => { try { await del(`/candidate/skills/${s.id}`); toast.success(`${s.name} removed.`); reload() } catch (e) { toast.error(e.message) } }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader title="Your skills" subtitle={`${items.length} added`} />
        {items.length === 0 ? <EmptyState icon={Wrench} title="No skills yet" message="Skills power job recommendations and recruiter search." /> : (
          <ul className="divide-y divide-line">
            {items.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1"><p className="font-medium">{s.name}</p><p className="text-xs text-muted">{s.category}</p></div>
                {s.proficiency_level && <Badge tone="blue">{titleCase(s.proficiency_level)}</Badge>}
                {s.years_of_experience != null && <span className="text-xs text-muted">{s.years_of_experience} yr</span>}
                <button onClick={() => remove(s)} aria-label={`Remove ${s.name}`} className="rounded-full p-2 text-muted hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="h-fit p-5">
        <h2 className="mb-4 text-[15px] font-semibold">Add or update a skill</h2>
        <form onSubmit={add} className="space-y-4">
          <Select label="Skill" required value={f.skill_id} onChange={(e) => setF({ ...f, skill_id: e.target.value })}>
            <option value="">Choose a skill…</option>
            {(catalog.data?.skills || []).map((s) => <option key={s.id} value={s.id}>{s.name}{have.has(s.id) ? ' (update)' : ''}</option>)}
          </Select>
          <Select label="Proficiency" value={f.proficiency_level} onChange={(e) => setF({ ...f, proficiency_level: e.target.value })}>
            {['beginner', 'intermediate', 'advanced', 'expert'].map((l) => <option key={l} value={l}>{titleCase(l)}</option>)}
          </Select>
          <Input label="Years of experience" type="number" min="0" max="60" step="0.5" value={f.years_of_experience} onChange={(e) => setF({ ...f, years_of_experience: e.target.value })} />
          <Button type="submit" className="w-full" loading={busy} disabled={!f.skill_id}>Save skill</Button>
        </form>
      </Card>
    </div>
  )
}
