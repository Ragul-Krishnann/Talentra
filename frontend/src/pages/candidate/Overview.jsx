import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, FileText, MessageSquareText, XCircle, Star } from 'lucide-react'
import { Async, Button, Card, CardHeader, CompanyTile, EmptyState, Loading, PageHeader, StatCard, StatusBadge, Table, Td, Th } from '../../components/ui'
import { Donut } from '../../components/charts'
import { JobCard } from '../../components/JobParts'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDate, timeAgo } from '../../lib/format'

export default function CandidateOverview() {
  useTitle('Overview')
  const state = useAsync(() => get('/candidate/dashboard'), [])
  return (
    <Async state={state}>
      {(d) => {
        const s = d.stats
        return (
          <>
            <PageHeader title={`Hello, ${d.profile.first_name}`} subtitle="Here’s where your job search stands."
              actions={<Link to="/candidate/jobs"><Button>Find jobs</Button></Link>} />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <StatCard label="Applications" value={s.total} icon={FileText} tone="blue" />
              <StatCard label="Pending" value={s.pending} icon={Clock} tone="slate" hint="Submitted or reviewing" />
              <StatCard label="Shortlisted" value={s.shortlisted} icon={Star} tone="purple" />
              <StatCard label="Interviews" value={s.interview} icon={MessageSquareText} tone="orange" />
              <StatCard label="Rejected" value={s.rejected} icon={XCircle} tone="red" />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
              <Card>
                <CardHeader title="Recent applications" action={<Link to="/candidate/applications" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>} />
                {d.recent_applications.length === 0 ? (
                  <EmptyState title="No applications yet" message="Find a role you like and apply in a minute." action={<Link to="/candidate/jobs"><Button>Browse jobs</Button></Link>} />
                ) : (
                  <Table>
                    <thead><tr><Th>Job</Th><Th>Applied</Th><Th>Status</Th></tr></thead>
                    <tbody>
                      {d.recent_applications.map((a) => (
                        <tr key={a.id}>
                          <Td><Link to={`/candidate/jobs/${a.job_id}`} className="flex items-center gap-3 hover:text-brand-600"><CompanyTile name={a.company_name} size={38} /><span><span className="block font-medium">{a.title}</span><span className="text-xs text-muted">{a.company_name}</span></span></Link></Td>
                          <Td className="text-muted">{formatDate(a.applied_at)}</Td>
                          <Td><StatusBadge status={a.status} /></Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
              <div className="space-y-6">
                <Card>
                  <CardHeader title="Application status" />
                  <div className="p-3"><Donut data={d.status_breakdown} height={230} /></div>
                </Card>
                <Card className="p-5">
                  <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">Profile strength</h2><span className="text-sm font-semibold text-brand-600">{d.completeness.percent}%</span></div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${d.completeness.percent}%` }} /></div>
                  {d.completeness.missing.length ? (
                    <>
                      <p className="mt-3 text-sm text-muted">Add: {d.completeness.missing.join(', ').toLowerCase()}.</p>
                      <Link to="/candidate/profile"><Button variant="soft" size="sm" className="mt-3">Complete profile</Button></Link>
                    </>
                  ) : <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={16} />Your profile is complete.</p>}
                </Card>
              </div>
            </div>

            <h2 className="mb-4 mt-10 text-lg font-semibold">Recommended for you</h2>
            {d.recommended_jobs.length === 0 ? <Card><EmptyState title="No recommendations yet" message="Add skills to your profile and we’ll match open jobs." /></Card> : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {d.recommended_jobs.map((j) => <JobCard key={j.id} job={j} to={`/candidate/jobs/${j.id}`} />)}
              </div>
            )}

            {d.recently_viewed.length > 0 && (
              <>
                <h2 className="mb-4 mt-10 text-lg font-semibold">Recently viewed</h2>
                <Card className="divide-y divide-line">
                  {d.recently_viewed.map((j) => (
                    <Link key={j.id} to={`/candidate/jobs/${j.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                      <CompanyTile name={j.company_name} size={38} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{j.title}</span><span className="text-xs text-muted">{j.company_name}{j.location ? ` • ${j.location}` : ''}</span></span>
                      <span className="shrink-0 text-xs text-muted">{timeAgo(j.viewed_at)}</span>
                    </Link>
                  ))}
                </Card>
              </>
            )}
          </>
        )
      }}
    </Async>
  )
}
export { Loading }
