import { Link } from 'react-router-dom'
import { Briefcase, ClipboardList, FileText, Handshake, UserCheck, Users } from 'lucide-react'
import { Async, Button, Card, CardHeader, EmptyState, PageHeader, StatCard, StatusBadge, Table, Td, Th } from '../../components/ui'
import { Donut } from '../../components/charts'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDate } from '../../lib/format'

export default function RecruiterOverview() {
  useTitle('Overview')
  const state = useAsync(() => get('/recruiter/dashboard'), [])
  return (
    <Async state={state}>
      {(d) => {
        const s = d.stats
        return (
          <>
            <PageHeader title={`Hello, ${d.recruiter.first_name}`} subtitle={`${d.recruiter.organisation_name} • you can see work assigned to your organisation.`}
              actions={<Link to="/recruiter/candidates"><Button>Search candidates</Button></Link>} />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <StatCard label="Talent pool" value={s.talent_pool} icon={Users} tone="blue" />
              <StatCard label="Assigned jobs" value={s.assigned_jobs} icon={Briefcase} tone="purple" />
              <StatCard label="Open assigned" value={s.open_assigned_jobs} icon={ClipboardList} tone="green" />
              <StatCard label="Applications" value={s.applications} icon={FileText} tone="orange" />
              <StatCard label="Active requests" value={s.active_requests} icon={Handshake} tone="teal" hint={`${s.sourcing_requests} total`} />
              <StatCard label="Sourced" value={s.sourced_candidates} icon={UserCheck} tone="slate" />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card><CardHeader title="Applications on assigned jobs" /><div className="p-3"><Donut data={d.application_status} /></div></Card>
              <Card><CardHeader title="Sourced candidates by status" /><div className="p-3"><Donut data={d.sourced_status} /></div></Card>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Assigned jobs" action={<Link to="/recruiter/jobs" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>} />
                {d.assigned_jobs.length === 0 ? <EmptyState title="No assigned jobs" message="An administrator assigns jobs to your organisation." /> : (
                  <Table className="min-w-0"><thead><tr><Th>Job</Th><Th>Status</Th><Th>Applicants</Th></tr></thead>
                    <tbody>{d.assigned_jobs.map((j) => <tr key={j.id}><Td><p className="font-medium">{j.title}</p><p className="text-xs text-muted">{j.company_name}</p></Td><Td><StatusBadge status={j.status} /></Td><Td>{j.applicants}</Td></tr>)}</tbody></Table>)}
              </Card>
              <Card>
                <CardHeader title="Recent sourcing requests" action={<Link to="/recruiter/sourcing" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>} />
                {d.recent_requests.length === 0 ? <EmptyState title="No sourcing requests" message="Create one to track candidates you submit." /> : (
                  <Table className="min-w-0"><thead><tr><Th>Request</Th><Th>Status</Th><Th>Filled</Th></tr></thead>
                    <tbody>{d.recent_requests.map((r) => <tr key={r.id}><Td><p className="font-medium">{r.title}</p><p className="text-xs text-muted">{formatDate(r.created_at)}</p></Td><Td><StatusBadge status={r.status} /></Td><Td>{r.submitted}/{r.number_of_candidates}</Td></tr>)}</tbody></Table>)}
              </Card>
            </div>
          </>
        )
      }}
    </Async>
  )
}
