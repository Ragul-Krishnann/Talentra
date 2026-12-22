import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Users } from 'lucide-react'
import Discovery from '../../components/Discovery'
import CandidateView from '../../components/CandidateView'
import { Async, Button, Card, EmptyState, Loading, Modal, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, Td, Th } from '../../components/ui'
import { get, patch } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { APPLICATION_STATUSES, EMPLOYER_SETTABLE, formatDate, fullName, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function EmployerApplicants() {
  useTitle('Applicants')
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const jobId = params.get('job_id') || ''
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const [openId, setOpenId] = useState(null)
  const jobs = useAsync(() => get('/employer/jobs', { per_page: 50 }), [])
  const state = useAsync(() => get('/employer/applications', { job_id: jobId || undefined, status: status || undefined, q: dq || undefined, page }), [jobId, status, dq, page])
  const detail = useAsync(() => (openId ? get(`/employer/applications/${openId}`) : null), [openId])
  const [saving, setSaving] = useState(false)

  const setApplicationStatus = async (id, s) => {
    setSaving(true)
    try { await patch(`/employer/applications/${id}`, { status: s }); toast.success(`Marked as ${s}.`); state.reload(); detail.reload() }
    catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }
  const a = detail.data?.application

  return (
    <>
      <PageHeader title="Applicants" subtitle="Everyone who applied to your jobs." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-64" placeholder="Search candidate name" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search applicants" />
          <Select aria-label="Filter by job" value={jobId} onChange={(e) => { const n = new URLSearchParams(params); e.target.value ? n.set('job_id', e.target.value) : n.delete('job_id'); setParams(n); setPage(1) }} className="!h-10 min-w-52">
            <option value="">All jobs</option>{(jobs.data?.jobs || []).map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</Select>
          <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="!h-10 min-w-40">
            <option value="">All statuses</option>{APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
        </div>
        <Async state={state}>
          {(d) => d.applications.length === 0 ? <EmptyState icon={Users} title="No applicants found" message="Try changing the filters, or publish a job to start receiving applications." /> : (
            <>
              <Discovery key={JSON.stringify([jobId,status,dq,page])} items={d.applications} path="/employer/applicants"
                busy={state.loading} onDetails={setOpenId} renderCard={r => (
                  <button onClick={() => setOpenId(r.id)} className="rounded-2xl border border-line bg-white p-5 text-left">
                    <StatusBadge status={r.status} />
                    <p className="mt-4 text-xl font-semibold">{fullName(r)}</p>
                    <p className="mt-1 font-medium">{r.job_title}</p>
                    <p className="mt-3 text-sm text-muted">{r.location && r.location+' · '}Applied {formatDate(r.applied_at)}</p>
                  </button>
                )}>
              <Table>
                <thead><tr><Th>Candidate</Th><Th>Job</Th><Th>Applied</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody>{d.applications.map((r) => (
                  <tr key={r.id}>
                    <Td><p className="font-medium">{fullName(r)}</p><p className="text-xs text-muted">{r.email}{r.location ? ` • ${r.location}` : ''}</p></Td>
                    <Td className="text-muted">{r.job_title}</Td><Td className="text-muted">{formatDate(r.applied_at)}</Td>
                    <Td><StatusBadge status={r.status} /></Td>
                    <Td className="text-right"><Button size="sm" variant="outline" onClick={() => setOpenId(r.id)}>Review</Button></Td>
                  </tr>))}</tbody>
              </Table>
              </Discovery>
              <Pagination pagination={d.pagination} onPage={setPage} />
            </>)}
        </Async>
      </Card>

      <Modal open={!!openId} onClose={() => setOpenId(null)} size="lg" title={a ? fullName(a) : 'Applicant'}>
        {detail.loading && !a ? <Loading /> : a && (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
              <div><p className="text-sm font-medium">{a.job_title}</p><p className="text-xs text-muted">Applied {formatDate(a.applied_at)}</p></div>
              <div className="flex items-center gap-3"><StatusBadge status={a.status} />
                {a.status === 'withdrawn' ? <span className="text-xs text-muted">Withdrawn by candidate</span> : (
                  <Select aria-label="Change status" value="" disabled={saving} onChange={(e) => e.target.value && setApplicationStatus(a.id, e.target.value)} className="!h-9 min-w-40 !text-xs">
                    <option value="">Change status…</option>{EMPLOYER_SETTABLE.filter((s) => s !== a.status).map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>)}
              </div>
            </div>
            {a.cover_letter && <div className="mb-2"><h3 className="mb-2 text-sm font-semibold">Cover letter</h3><p className="whitespace-pre-line rounded-2xl border border-line p-4 text-sm leading-7 text-slate-600">{a.cover_letter}</p></div>}
            <CandidateView c={a} />
          </>)}
      </Modal>
    </>
  )
}
