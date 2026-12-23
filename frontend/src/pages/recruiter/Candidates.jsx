import Discovery from '../../components/Discovery'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MapPin, Search, Users } from 'lucide-react'
import CandidateView from '../../components/CandidateView'
import { Async, Avatar, Badge, Button, Card, EmptyState, Modal, PageHeader, Pagination, Select, SearchInput, cn } from '../../components/ui'
import { get, post } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { fullName } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function RecruiterCandidates() {
  useTitle('Candidates')
  const [q, setQ] = useState('')
  const [location, setLocation] = useState('')
  const [skills, setSkills] = useState([])
  const [page, setPage] = useState(1)
  const dq = useDebounced(q); const dl = useDebounced(location)
  const catalog = useAsync(() => get('/skills'), [])
  const state = useAsync(() => get('/recruiter/candidates', { q: dq || undefined, location: dl || undefined, skills: skills.join(',') || undefined, page }), [dq, dl, skills.join(','), page])
  const toggle = (id) => { setSkills((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); setPage(1) }
  return (
    <>
      <PageHeader title="Candidates" subtitle="Search the talent pool. Selecting several skills finds people who have all of them." />
      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SearchInput icon={Search} placeholder="Search by name" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search by name" />
          <SearchInput icon={MapPin} placeholder="Location" value={location} onChange={(e) => { setLocation(e.target.value); setPage(1) }} aria-label="Location" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(catalog.data?.skills || []).map((s) => (
            <button key={s.id} onClick={() => toggle(s.id)} aria-pressed={skills.includes(s.id)}
              className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', skills.includes(s.id) ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:text-text')}>{s.name}</button>))}
          {skills.length > 0 && <button onClick={() => setSkills([])} className="px-2 text-xs font-medium text-rose-500 hover:underline">Clear skills</button>}
        </div>
      </Card>
      <Async state={state}>
        {(d) => d.candidates.length === 0 ? <Card><EmptyState icon={Users} title="No candidates match" message="Remove a skill or broaden the location to see more people." /></Card> : (
          <>
            <p className="mb-3 text-sm text-muted">{d.pagination.total.toLocaleString()} candidate{d.pagination.total === 1 ? '' : 's'}</p>
            <Discovery key={JSON.stringify([dq,dl,skills,page])} items={d.candidates} path="/recruiter/candidates" busy={state.loading}>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {d.candidates.map((c) => (
                <Link key={c.id} to={`/recruiter/candidates/${c.id}`} className="min-w-0 rounded-card bg-white p-5 shadow-card transition-shadow hover:shadow-[0_10px_30px_-10px_rgb(36_56_90/0.25)]">
                  <div className="flex items-center gap-3"><Avatar name={fullName(c)} size={44} />
                    <div className="min-w-0"><p className="truncate font-semibold">{fullName(c)}</p><p className="flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{c.location || 'Location not set'}</p></div></div>
                  {c.summary && <p className="mt-3 line-clamp-2 text-[13px] text-muted">{c.summary}</p>}
                  <div className="mt-3 flex flex-wrap gap-1.5">{c.skills.slice(0, 4).map((s) => <Badge key={s.name} tone="blue">{s.name}</Badge>)}{c.skills.length > 4 && <Badge>+{c.skills.length - 4}</Badge>}</div>
                </Link>))}
            </div>
            </Discovery>
            <Card className="mt-4"><Pagination pagination={d.pagination} onPage={setPage} /></Card>
          </>)}
      </Async>
    </>
  )
}

export function RecruiterCandidateDetail() {
  const { id } = useParams()
  const toast = useToast()
  const state = useAsync(() => get(`/recruiter/candidates/${id}`), [id])
  const requests = useAsync(() => get('/recruiter/sourcing-requests', { per_page: 50 }), [])
  const [open, setOpen] = useState(false)
  const [reqId, setReqId] = useState('')
  const [busy, setBusy] = useState(false)
  useTitle(state.data ? fullName(state.data.candidate) : 'Candidate')
  const activeReqs = (requests.data?.requests || []).filter((r) => ['open', 'in_progress'].includes(r.status))
  const add = async () => {
    setBusy(true)
    try { await post(`/recruiter/sourcing-requests/${reqId}/candidates`, { candidate_id: Number(id) }); toast.success('Candidate added to the sourcing request.'); setOpen(false) }
    catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <Link to="/recruiter/candidates" className="mb-4 inline-flex text-sm text-muted hover:text-text">← Back to candidates</Link>
      <Async state={state}>
        {(d) => (
          <Card className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4"><Avatar name={fullName(d.candidate)} size={60} /><h1 className="text-2xl font-semibold tracking-tight">{fullName(d.candidate)}</h1></div>
              <Button onClick={() => setOpen(true)}>Add to sourcing request</Button>
            </div>
            <div className="mt-6"><CandidateView c={d.candidate} /></div>
          </Card>)}
      </Async>
      <Modal open={open} onClose={() => setOpen(false)} title="Add to sourcing request"
        footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={add} loading={busy} disabled={!reqId}>Add candidate</Button></>}>
        {activeReqs.length === 0 ? <p className="text-sm text-muted">You have no open sourcing requests. <Link to="/recruiter/sourcing" className="text-brand-600 hover:underline">Create one first</Link>.</p> : (
          <Select label="Sourcing request" value={reqId} onChange={(e) => setReqId(e.target.value)}><option value="">Choose a request…</option>{activeReqs.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select>)}
      </Modal>
    </>
  )
}
