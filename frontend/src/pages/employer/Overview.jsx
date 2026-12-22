import { Link } from 'react-router-dom'
import { BriefcaseBusiness, CheckCircle2, FileText, FileEdit, Lock, PauseCircle } from 'lucide-react'
import { Async, Badge, Button, Card, CardHeader, EmptyState, PageHeader, StatCard, StatusBadge, Table, Td, Th } from '../../components/ui'
import { Bars, Donut } from '../../components/charts'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { fullName, timeAgo } from '../../lib/format'

export default function EmployerOverview() {
  useTitle('Overview')
  const state = useAsync(() => get('/employer/dashboard'), [])
  return (
    <Async state={state}>
      {(d) => {
        const s = d.stats
        return (
          <>
            <PageHeader title={d.company.company_name} subtitle="Your hiring pipeline at a glance."
              actions={<>
                {d.company.verification_status !== 'verified' && <Badge tone={d.company.verification_status === 'rejected' ? 'red' : 'orange'}>Verification {d.company.verification_status}</Badge>}
                <Link to="/employer/jobs/new"><Button>Post a job</Button></Link></>} />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <StatCard label="Total jobs" value={s.total_jobs} icon={BriefcaseBusiness} tone="blue" />
              <StatCard label="Active" value={s.active_jobs} icon={CheckCircle2} tone="green" />
              <StatCard label="Draft" value={s.draft_jobs} icon={FileEdit} tone="slate" />
              <StatCard label="Paused" value={s.paused_jobs} icon={PauseCircle} tone="orange" />
              <StatCard label="Closed" value={s.closed_jobs} icon={Lock} tone="red" />
              <StatCard label="Applications" value={s.total_applications} icon={FileText} tone="purple" />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card><CardHeader title="Applications by status" /><div className="p-3"><Donut data={d.application_status} /></div></Card>
              <Card><CardHeader title="Most applied jobs" subtitle="Top 5 by applicants" /><div className="p-3"><Bars data={d.top_jobs} x="title" y="applicants" horizontal height={240} /></div></Card>
            </div>
            <Card className="mt-6">
              <CardHeader title="Recent applicants" action={<Link to="/employer/applicants" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>} />
              {d.recent_applicants.length === 0 ? <EmptyState title="No applicants yet" message="Applicants appear here as soon as candidates apply to your open jobs." /> : (
                <Table>
                  <thead><tr><Th>Candidate</Th><Th>Job</Th><Th>Applied</Th><Th>Status</Th></tr></thead>
                  <tbody>{d.recent_applicants.map((a) => (
                    <tr key={a.id}><Td className="font-medium">{fullName(a)}</Td><Td className="text-muted">{a.job_title}</Td><Td className="text-muted">{timeAgo(a.applied_at)}</Td><Td><StatusBadge status={a.status} /></Td></tr>))}</tbody>
                </Table>)}
            </Card>
          </>
        )
      }}
    </Async>
  )
}
