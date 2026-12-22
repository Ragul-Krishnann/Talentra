import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, Pencil, Users } from 'lucide-react'
import { Async, Button, Card, ConfirmDialog, EmptyState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, Td, Th } from '../../components/ui'
import { get, post } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { JOB_STATUSES, formatDate, jobTypeLabel, salaryRange, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

const ACTIONS = {
  draft: [['publish', 'Publish'], ['close', 'Close']],
  open: [['pause', 'Pause'], ['fill', 'Mark filled'], ['close', 'Close']],
  paused: [['publish', 'Resume'], ['close', 'Close']],
  closed: [['publish', 'Reopen']],
  filled: [],
}
const CONFIRM = {
  publish: 'This makes the job visible to candidates, who can start applying.',
  pause: 'The job will be hidden from candidates until you resume it. Existing applications are kept.',
  fill: 'The job will be marked as filled and hidden from candidates.',
  close: 'The job will be hidden from candidates and stop accepting applications.',
}

export default function EmployerJobs() {
  useTitle('Jobs')
  const toast = useToast()
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const state = useAsync(() => get('/employer/jobs', { status: status || undefined, q: dq || undefined, page }), [status, dq, page])

  const run = async () => {
    setBusy(true)
    try { await post(`/employer/jobs/${pending.job.id}/${pending.action}`); toast.success(`“${pending.job.title}” updated.`); state.reload() }
    catch (e) { toast.error(e.message) } finally { setBusy(false); setPending(null) }
  }
  return (
    <>
      <PageHeader title="Jobs" subtitle="Create, publish and manage your job postings."
        actions={<Link to="/employer/jobs/new"><Button>Post a job</Button></Link>} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" placeholder="Search by title" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search jobs" />
          <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="!h-10 min-w-40">
            <option value="">All statuses</option>{JOB_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>
        </div>
        <Async state={state}>
          {(d) => d.jobs.length === 0 ? (
            <EmptyState icon={BriefcaseBusiness} title={q || status ? 'No jobs match these filters' : 'No jobs yet'} message="Draft a job and publish it when you’re ready."
              action={<Link to="/employer/jobs/new"><Button>Post your first job</Button></Link>} />
          ) : (
            <>
              <Table className="min-h-[200px]">
                <thead><tr><Th>Job</Th><Th>Status</Th><Th>Applicants</Th><Th>Closes</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody>{d.jobs.map((j) => (
                  <tr key={j.id}>
                    <Td><p className="font-medium">{j.title}</p><p className="text-xs text-muted">{jobTypeLabel(j.job_type)}{j.location ? ` • ${j.location}` : ''} • {salaryRange(j)}</p></Td>
                    <Td><StatusBadge status={j.status} /></Td>
                    <Td><Link to={`/employer/applicants?job_id=${j.id}`} className="inline-flex items-center gap-1.5 text-brand-600 hover:underline"><Users size={14} />{j.applicants}</Link></Td>
                    <Td className="text-muted">{formatDate(j.closing_at)}</Td>
                    <Td>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" variant="outline" icon={Pencil} onClick={() => navigate(`/employer/jobs/${j.id}/edit`)}>Edit</Button>
                        {ACTIONS[j.status].map(([a, label]) => (
                          <Button key={a} size="sm" variant={a === 'close' ? 'ghost' : 'soft'} onClick={() => setPending({ job: j, action: a, label })}>{label}</Button>))}
                      </div>
                    </Td>
                  </tr>))}</tbody>
              </Table>
              <Pagination pagination={d.pagination} onPage={setPage} />
            </>
          )}
        </Async>
      </Card>
      <ConfirmDialog open={!!pending} loading={busy} danger={pending?.action === 'close'} title={pending ? `${pending.label} “${pending.job.title}”?` : ''}
        confirmLabel={pending?.label} message={pending ? CONFIRM[pending.action] : ''} onConfirm={run} onClose={() => setPending(null)} />
    </>
  )
}
