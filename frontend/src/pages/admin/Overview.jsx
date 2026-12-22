import { Briefcase, Building2, FileText, ShieldAlert, UserCog, UserRound, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Async, Badge, Card, CardHeader, PageHeader, StatCard, StatusBadge, Table, Td, Th } from '../../components/ui'
import { Bars, Donut } from '../../components/charts'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDate, titleCase } from '../../lib/format'

export default function AdminOverview() {
  useTitle('Overview')
  const state = useAsync(() => get('/admin/dashboard'), [])
  return (
    <Async state={state}>
      {(d) => {
        const s = d.stats
        return (
          <>
            <PageHeader title="Platform overview" subtitle="Live numbers from the Talentra database." />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard label="Total users" value={s.total_users} icon={UserCog} tone="blue" hint={`${s.active_users.toLocaleString()} active`} />
              <StatCard label="Candidates" value={s.candidates} icon={UserRound} tone="purple" />
              <StatCard label="Employers" value={s.employers} icon={Building2} tone="green" hint={s.pending_employers ? `${s.pending_employers} awaiting verification` : 'All reviewed'} />
              <StatCard label="Recruiters" value={s.recruiters} icon={Users} tone="teal" />
              <StatCard label="Total jobs" value={s.total_jobs} icon={Briefcase} tone="orange" />
              <StatCard label="Active jobs" value={s.active_jobs} icon={Briefcase} tone="green" hint="Open and not expired" />
              <StatCard label="Applications" value={s.total_applications} icon={FileText} tone="blue" />
              <StatCard label="Errors (7 days)" value={s.recent_errors} icon={ShieldAlert} tone={s.recent_errors ? 'red' : 'slate'} />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <Card><CardHeader title="Application status" /><div className="p-3"><Donut data={d.application_status} /></div></Card>
              <Card><CardHeader title="Applications per month" subtitle="Last 6 months" /><div className="p-3"><Bars data={d.applications_by_month} /></div></Card>
              <Card><CardHeader title="Users by role" /><div className="p-3"><Bars data={d.users_by_role} x="role" horizontal /></div></Card>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <Card><CardHeader title="Jobs by status" /><div className="p-3"><Donut data={d.job_status} /></div></Card>
              <Card><CardHeader title="Jobs posted per month" subtitle="Last 6 months" /><div className="p-3"><Bars data={d.jobs_by_month} color="#8b5cf6" /></div></Card>
              <Card>
                <CardHeader title="Recent registrations" action={<Link to="/admin/users" className="text-sm font-medium text-brand-600 hover:underline">All users</Link>} />
                <ul className="divide-y divide-line">{d.recent_registrations.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-5 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{u.name || u.email}</p><p className="truncate text-xs text-muted">{u.email}</p></div><Badge tone="blue">{titleCase(u.role)}</Badge></li>))}</ul>
              </Card>
            </div>
            <Card className="mt-6">
              <CardHeader title="Recent job postings" action={<Link to="/admin/jobs" className="text-sm font-medium text-brand-600 hover:underline">All jobs</Link>} />
              <Table><thead><tr><Th>Job</Th><Th>Employer</Th><Th>Posted</Th><Th>Status</Th></tr></thead>
                <tbody>{d.recent_jobs.map((j) => <tr key={j.id}><Td className="font-medium">{j.title}</Td><Td className="text-muted">{j.company_name}</Td><Td className="text-muted">{formatDate(j.posted_at)}</Td><Td><StatusBadge status={j.status} /></Td></tr>)}</tbody></Table>
            </Card>
          </>
        )
      }}
    </Async>
  )
}
