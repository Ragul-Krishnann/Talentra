import { useState } from 'react'
import { Briefcase } from 'lucide-react'
import { Async, Badge, Card, EmptyState, PageHeader, Pagination, Select, StatusBadge, Table, Tabs, Td, Th } from '../../components/ui'
import { get, patch } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { EMPLOYER_SETTABLE, formatDate, fullName, jobTypeLabel, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function RecruiterJobs() {
  useTitle('Assigned jobs')
  const toast = useToast()
  const [tab, setTab] = useState('jobs')
  const [jp, setJp] = useState(1)
  const [ap, setAp] = useState(1)
  const [jobId, setJobId] = useState('')
  const jobs = useAsync(() => get('/recruiter/jobs', { page: jp }), [jp])
  const apps = useAsync(() => get('/recruiter/applications', { page: ap, job_id: jobId || undefined }), [ap, jobId])
  const allJobs = useAsync(() => get('/recruiter/jobs', { per_page: 50 }), [])

  const change = async (id, status) => {
    try { await patch(`/recruiter/applications/${id}`, { status }); toast.success(`Marked as ${status}.`); apps.reload() } catch (e) { toast.error(e.message) }
  }
  return (
    <>
      <PageHeader title="Assigned jobs" subtitle="Jobs assigned to recruiters in your organisation, and their applications." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'jobs', label: 'Jobs' }, { value: 'applications', label: 'Applications' }]} /></div>
      {tab === 'jobs' ? (
        <Card><Async state={jobs}>{(d) => d.jobs.length === 0 ? <EmptyState icon={Briefcase} title="No jobs assigned yet" message="When an administrator assigns jobs to your organisation they’ll show up here." /> : (
          <><Table><thead><tr><Th>Job</Th><Th>Status</Th><Th>Applicants</Th><Th>Recruiters</Th><Th>Closes</Th></tr></thead>
            <tbody>{d.jobs.map((j) => <tr key={j.id}><Td><p className="font-medium">{j.title}</p><p className="text-xs text-muted">{j.company_name} • {jobTypeLabel(j.job_type)}{j.location ? ` • ${j.location}` : ''}</p></Td>
              <Td><StatusBadge status={j.status} /></Td><Td>{j.applicants}</Td><Td className="text-muted">{j.recruiters}{j.mine && <Badge tone="blue" className="ml-2">You</Badge>}</Td><Td className="text-muted">{formatDate(j.closing_at)}</Td></tr>)}</tbody></Table>
            <Pagination pagination={d.pagination} onPage={setJp} /></>)}</Async></Card>
      ) : (
        <Card>
          <div className="border-b border-line p-4"><Select aria-label="Filter by job" value={jobId} onChange={(e) => { setJobId(e.target.value); setAp(1) }} className="!h-10 max-w-xs">
            <option value="">All assigned jobs</option>{(allJobs.data?.jobs || []).map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</Select></div>
          <Async state={apps}>{(d) => d.applications.length === 0 ? <EmptyState title="No applications" message="Nothing has been submitted to your assigned jobs yet." /> : (
            <><Table><thead><tr><Th>Candidate</Th><Th>Job</Th><Th>Applied</Th><Th>Status</Th><Th>Update</Th></tr></thead>
              <tbody>{d.applications.map((a) => <tr key={a.id}><Td><p className="font-medium">{fullName(a)}</p><p className="text-xs text-muted">{a.location}</p></Td><Td className="text-muted">{a.job_title}</Td><Td className="text-muted">{formatDate(a.applied_at)}</Td>
                <Td><StatusBadge status={a.status} /></Td>
                <Td>{a.status === 'withdrawn' ? <span className="text-xs text-muted">Withdrawn</span> : <Select aria-label="Change status" value="" onChange={(e) => e.target.value && change(a.id, e.target.value)} className="!h-9 min-w-36 !text-xs"><option value="">Change…</option>{EMPLOYER_SETTABLE.filter((s) => s !== a.status).map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>}</Td></tr>)}</tbody></Table>
              <Pagination pagination={d.pagination} onPage={setAp} /></>)}</Async>
        </Card>)}
    </>
  )
}
