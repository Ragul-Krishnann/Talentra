import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Handshake, Plus } from 'lucide-react'
import { Async, Button, Card, EmptyState, Input, Modal, PageHeader, Pagination, Select, StatusBadge, Table, Td, Textarea, Th } from '../../components/ui'
import { get, patch, post } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDate, fullName, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

const REQ_STATUS = ['open', 'in_progress', 'completed', 'cancelled']
const SOURCED_STATUS = ['submitted', 'reviewing', 'shortlisted', 'rejected', 'hired']

export default function RecruiterSourcing() {
  useTitle('Sourcing')
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [create, setCreate] = useState(false)
  const [form, setForm] = useState({ title: '', requirements: '', number_of_candidates: 1, job_id: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(null)
  const state = useAsync(() => get('/recruiter/sourcing-requests', { page, status: status || undefined }), [page, status])
  const jobs = useAsync(() => get('/recruiter/jobs', { per_page: 50 }), [])
  const cands = useAsync(() => (view ? get(`/recruiter/sourcing-requests/${view.id}/candidates`) : null), [view?.id])

  const submit = async () => {
    setBusy(true); setErrors({})
    try {
      await post('/recruiter/sourcing-requests', { title: form.title, requirements: form.requirements, number_of_candidates: form.number_of_candidates, job_id: form.job_id || null })
      toast.success('Sourcing request created.'); setCreate(false); setForm({ title: '', requirements: '', number_of_candidates: 1, job_id: '' }); state.reload()
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(e.message) } finally { setBusy(false) }
  }
  const setReqStatus = async (r, s) => { try { await patch(`/recruiter/sourcing-requests/${r.id}`, { status: s }); toast.success('Request updated.'); state.reload() } catch (e) { toast.error(e.message) } }
  const setSourced = async (id, s) => { try { await patch(`/recruiter/sourced-candidates/${id}`, { status: s }); toast.success('Status updated.'); cands.reload(); state.reload() } catch (e) { toast.error(e.message) } }

  return (
    <>
      <PageHeader title="Sourcing" subtitle="Track the candidates you submit for each hiring need."
        actions={<Button icon={Plus} onClick={() => setCreate(true)}>New request</Button>} />
      <Card>
        <div className="border-b border-line p-4"><Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="!h-10 max-w-48"><option value="">All statuses</option>{REQ_STATUS.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></div>
        <Async state={state}>{(d) => d.requests.length === 0 ? <EmptyState icon={Handshake} title="No sourcing requests" message="Create a request, then add candidates from the Candidates page." action={<Button onClick={() => setCreate(true)}>New request</Button>} /> : (
          <><Table><thead><tr><Th>Request</Th><Th>Linked job</Th><Th>Candidates</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{d.requests.map((r) => <tr key={r.id}><Td><p className="font-medium">{r.title}</p><p className="text-xs text-muted">{r.recruiter_name} • {formatDate(r.created_at)}</p></Td>
              <Td className="text-muted">{r.job_title || '–'}</Td><Td>{r.submitted} of {r.number_of_candidates}</Td><Td><StatusBadge status={r.status} /></Td>
              <Td><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setView(r)}>Candidates</Button>
                <Select aria-label="Change status" value="" onChange={(e) => e.target.value && setReqStatus(r, e.target.value)} className="!h-8 min-w-28 !text-xs"><option value="">Status…</option>{REQ_STATUS.filter((s) => s !== r.status).map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></div></Td></tr>)}</tbody></Table>
            <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
      </Card>

      <Modal open={create} onClose={() => setCreate(false)} title="New sourcing request"
        footer={<><Button variant="outline" onClick={() => setCreate(false)}>Cancel</Button><Button onClick={submit} loading={busy}>Create request</Button></>}>
        <div className="space-y-4">
          <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} placeholder="e.g. Senior Python developers, Chennai" />
          <Textarea label="Requirements" value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} error={errors.requirements} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Candidates needed" type="number" min="1" value={form.number_of_candidates} onChange={(e) => setForm({ ...form, number_of_candidates: e.target.value })} error={errors.number_of_candidates} />
            <Select label="Linked job (optional)" value={form.job_id} onChange={(e) => setForm({ ...form, job_id: e.target.value })} error={errors.job_id}><option value="">None</option>{(jobs.data?.jobs || []).map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</Select>
          </div>
        </div>
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={view?.title || ''}>
        {view?.requirements && <p className="mb-5 whitespace-pre-line rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">{view.requirements}</p>}
        <Async state={cands}>{(d) => !d || d.candidates.length === 0 ? <EmptyState title="No candidates yet" message="Open a candidate’s profile and choose “Add to sourcing request”." action={<Link to="/recruiter/candidates"><Button>Find candidates</Button></Link>} /> : (
          <Table className="min-w-0"><thead><tr><Th>Candidate</Th><Th>Submitted</Th><Th>Status</Th></tr></thead>
            <tbody>{d.candidates.map((c) => <tr key={c.id}><Td><Link to={`/recruiter/candidates/${c.candidate_id}`} className="font-medium hover:text-brand-600">{fullName(c)}</Link><p className="text-xs text-muted">{c.location}</p></Td><Td className="text-muted">{formatDate(c.submitted_at)}</Td>
              <Td><Select aria-label="Candidate status" value={c.status} onChange={(e) => setSourced(c.id, e.target.value)} className="!h-9 min-w-36 !text-xs">{SOURCED_STATUS.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Td></tr>)}</tbody></Table>)}</Async>
      </Modal>
    </>
  )
}
