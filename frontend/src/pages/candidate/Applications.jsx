import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { Async, Button, Card, CompanyTile, ConfirmDialog, EmptyState, Modal, PageHeader, Pagination, Select, StatusBadge, Table, Td, Th } from '../../components/ui'
import { del, get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { APPLICATION_STATUSES, formatDate, jobTypeLabel, titleCase } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function CandidateApplications() {
  useTitle('My applications')
  const toast = useToast()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState(null)
  const [letter, setLetter] = useState(null)
  const [busy, setBusy] = useState(false)
  const state = useAsync(() => get('/candidate/applications', { status: status || undefined, page }), [status, page])

  const withdraw = async () => {
    setBusy(true)
    try { await del(`/candidate/applications/${target.id}`); toast.success('Application withdrawn.'); setTarget(null); state.reload() }
    catch (e) { toast.error(e.message); setTarget(null); state.reload() } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="My applications" subtitle="Track every application and its current status."
        actions={<Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="!h-10 min-w-44 !rounded-full">
          <option value="">All statuses</option>{APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>} />
      <Card>
        <Async state={state}>
          {(d) => d.applications.length === 0 ? (
            <EmptyState icon={FileText} title={status ? `No ${status} applications` : 'You haven’t applied yet'} message="Applications you submit will appear here with live status updates."
              action={<Link to="/candidate/jobs"><Button>Find jobs</Button></Link>} />
          ) : (
            <>
              <Table>
                <thead><tr><Th>Job</Th><Th>Type</Th><Th>Applied</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody>
                  {d.applications.map((a) => (
                    <tr key={a.id}>
                      <Td><div className="flex items-center gap-3"><CompanyTile name={a.company_name} size={38} />
                        <div><Link to={`/candidate/jobs/${a.job_id}`} className="font-medium hover:text-brand-600">{a.title}</Link><p className="text-xs text-muted">{a.company_name}{a.location ? ` • ${a.location}` : ''}</p></div></div></Td>
                      <Td className="text-muted">{jobTypeLabel(a.job_type)}</Td>
                      <Td className="text-muted">{formatDate(a.applied_at)}</Td>
                      <Td><StatusBadge status={a.status} /></Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-2">
                          {a.cover_letter && <Button size="sm" variant="ghost" onClick={() => setLetter(a)}>Cover letter</Button>}
                          {a.can_withdraw && <Button size="sm" variant="outline" onClick={() => setTarget(a)}>Withdraw</Button>}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination pagination={d.pagination} onPage={setPage} />
            </>
          )}
        </Async>
      </Card>
      <ConfirmDialog open={!!target} danger loading={busy} title="Withdraw application?" confirmLabel="Withdraw"
        message={target ? `You’re withdrawing from “${target.title}” at ${target.company_name}. You won’t be able to apply to this job again.` : ''}
        onConfirm={withdraw} onClose={() => setTarget(null)} />
      <Modal open={!!letter} onClose={() => setLetter(null)} title={letter ? `Cover letter – ${letter.title}` : ''}>
        <p className="whitespace-pre-line text-sm leading-7 text-slate-600">{letter?.cover_letter}</p>
      </Modal>
    </>
  )
}
