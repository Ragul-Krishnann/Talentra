import { useState } from 'react'
import { Briefcase } from 'lucide-react'
import { Async, Button, Card, EmptyState, Modal, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, Td, Th } from '../../components/ui'
import { get, patch, post } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { JOB_STATUSES, formatDate, jobTypeLabel, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function AdminJobs() {
  useTitle('Jobs')
  const toast = useToast()
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const [assign, setAssign] = useState(null); const [rid, setRid] = useState(''); const [busy, setBusy] = useState(false)
  const state = useAsync(() => get('/admin/jobs', { q: dq || undefined, status: status || undefined, page }), [dq, status, page])
  const recs = useAsync(() => get('/admin/recruiters'), [])
  const setJob = async (j, s) => { try { await patch(`/admin/jobs/${j.id}`, { status: s }); toast.success(`“${j.title}” is now ${s}.`); state.reload() } catch (e) { toast.error(e.message) } }
  const doAssign = async () => {
    setBusy(true)
    try { await post(`/admin/jobs/${assign.id}/assign`, { recruiter_id: Number(rid) }); toast.success('Recruiter assigned.'); setAssign(null); setRid(''); state.reload() } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="Jobs" subtitle="Platform-wide job oversight. Change a job’s status or assign a recruiter." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" placeholder="Search title or company" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search jobs" />
          <Select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="!h-10 min-w-40"><option value="">All statuses</option>{JOB_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
        </div>
        <Async state={state}>{(d) => d.jobs.length === 0 ? <EmptyState icon={Briefcase} title="No jobs found" message="Try a different search or filter." /> : (
          <><Table><thead><tr><Th>Job</Th><Th>Posted</Th><Th>Applicants</Th><Th>Recruiters</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{d.jobs.map((j) => <tr key={j.id}><Td><p className="font-medium">{j.title}</p><p className="text-xs text-muted">{j.company_name} • {jobTypeLabel(j.job_type)}</p></Td><Td className="text-muted">{formatDate(j.posted_at)}</Td><Td>{j.applicants}</Td><Td className="text-muted">{j.recruiters || '–'}</Td><Td><StatusBadge status={j.status} /></Td>
              <Td><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setAssign(j)}>Assign</Button>
                <Select aria-label="Change status" value="" onChange={(e) => e.target.value && setJob(j, e.target.value)} className="!h-8 min-w-28 !text-xs"><option value="">Status…</option>{JOB_STATUSES.filter((s) => s !== j.status).map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></div></Td></tr>)}</tbody></Table>
            <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
      </Card>
      <Modal open={!!assign} onClose={() => setAssign(null)} title="Assign a recruiter" size="sm"
        footer={<><Button variant="outline" onClick={() => setAssign(null)}>Cancel</Button><Button onClick={doAssign} loading={busy} disabled={!rid}>Assign</Button></>}>
        <p className="mb-4 text-sm text-muted">{assign?.title}</p>
        <Select label="Recruiter" value={rid} onChange={(e) => setRid(e.target.value)}><option value="">Choose…</option>{(recs.data?.recruiters || []).filter((r) => r.is_active).map((r) => <option key={r.id} value={r.id}>{r.first_name} {r.last_name || ''} — {r.organisation_name}</option>)}</Select>
      </Modal>
    </>
  )
}
