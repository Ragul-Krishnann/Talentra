import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { Async, Button, Card, EmptyState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, Td, Th } from '../../components/ui'
import { get, patch } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { formatDate } from '../../lib/format'
import { useToast } from '../../context/ToastContext'

export default function AdminEmployers() {
  useTitle('Employers')
  const toast = useToast()
  const [q, setQ] = useState(''); const [v, setV] = useState(''); const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const state = useAsync(() => get('/admin/employers', { q: dq || undefined, verification: v || undefined, page }), [dq, v, page])
  const set = async (e, s) => { try { await patch(`/admin/employers/${e.id}`, { verification_status: s }); toast.success(`${e.company_name} is now ${s}.`); state.reload() } catch (err) { toast.error(err.message) } }
  return (
    <>
      <PageHeader title="Employers" subtitle="Review and verify company accounts. Pending companies are listed first." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" placeholder="Search company or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search employers" />
          <Select aria-label="Verification" value={v} onChange={(e) => { setV(e.target.value); setPage(1) }} className="!h-10 min-w-44"><option value="">Any verification</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></Select>
        </div>
        <Async state={state}>{(d) => d.employers.length === 0 ? <EmptyState icon={Building2} title="No employers found" message="Try a different search or filter." /> : (
          <><Table><thead><tr><Th>Company</Th><Th>Jobs</Th><Th>Joined</Th><Th>Verification</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{d.employers.map((e) => <tr key={e.id}><Td><p className="font-medium">{e.company_name}</p><p className="text-xs text-muted">{e.email}{e.industry ? ` • ${e.industry}` : ''}</p></Td><Td>{e.jobs}</Td><Td className="text-muted">{formatDate(e.created_at)}</Td><Td><StatusBadge status={e.verification_status} /></Td>
              <Td><div className="flex justify-end gap-2">{e.verification_status !== 'verified' && <Button size="sm" variant="soft" onClick={() => set(e, 'verified')}>Verify</Button>}{e.verification_status !== 'rejected' && <Button size="sm" variant="outline" onClick={() => set(e, 'rejected')}>Reject</Button>}</div></Td></tr>)}</tbody></Table>
            <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
      </Card>
    </>
  )
}
