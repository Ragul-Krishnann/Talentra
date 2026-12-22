import { useState } from 'react'
import { UserCog } from 'lucide-react'
import { Async, Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader, Pagination, SearchInput, Select, Table, Td, Th } from '../../components/ui'
import { get, patch } from '../../lib/api'
import { useAsync, useDebounced, useTitle } from '../../lib/hooks'
import { formatDate, titleCase } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const ROLES = ['candidate', 'employer', 'recruiter', 'consultant', 'admin', 'super_admin']

export default function AdminUsers() {
  useTitle('Users')
  const { user: me } = useAuth()
  const toast = useToast()
  const [q, setQ] = useState(''); const [role, setRole] = useState(''); const [active, setActive] = useState(''); const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const [target, setTarget] = useState(null); const [busy, setBusy] = useState(false)
  const state = useAsync(() => get('/admin/users', { q: dq || undefined, role: role || undefined, active: active || undefined, page }), [dq, role, active, page])

  const toggle = async () => {
    setBusy(true)
    try { await patch(`/admin/users/${target.id}`, { is_active: !target.is_active }); toast.success(target.is_active ? 'Account deactivated.' : 'Account activated.'); state.reload() }
    catch (e) { toast.error(e.message) } finally { setBusy(false); setTarget(null) }
  }
  const canEdit = (u) => u.id !== me.id && (!['admin', 'super_admin'].includes(u.role) || me.role === 'super_admin')
  return (
    <>
      <PageHeader title="Users" subtitle="Search accounts and activate or deactivate access." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <SearchInput className="w-full sm:w-72" placeholder="Search name, company or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search users" />
          <Select aria-label="Role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1) }} className="!h-10 min-w-40"><option value="">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}</Select>
          <Select aria-label="Account status" value={active} onChange={(e) => { setActive(e.target.value); setPage(1) }} className="!h-10 min-w-40"><option value="">Any status</option><option value="true">Active</option><option value="false">Deactivated</option></Select>
        </div>
        <Async state={state}>{(d) => d.users.length === 0 ? <EmptyState icon={UserCog} title="No users found" message="Try a different search or filter." /> : (
          <><Table><thead><tr><Th>User</Th><Th>Role</Th><Th>Joined</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody>{d.users.map((u) => <tr key={u.id}><Td><p className="font-medium">{u.name || '–'}</p><p className="text-xs text-muted">{u.email}</p></Td>
              <Td><Badge tone="blue">{titleCase(u.role)}</Badge></Td><Td className="text-muted">{formatDate(u.created_at)}</Td>
              <Td><Badge tone={u.is_active ? 'green' : 'red'}>{u.is_active ? 'Active' : 'Deactivated'}</Badge></Td>
              <Td className="text-right">{canEdit(u) ? <Button size="sm" variant={u.is_active ? 'outline' : 'soft'} onClick={() => setTarget(u)}>{u.is_active ? 'Deactivate' : 'Activate'}</Button> : <span className="text-xs text-muted">{u.id === me.id ? 'You' : 'Protected'}</span>}</Td></tr>)}</tbody></Table>
            <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
      </Card>
      <ConfirmDialog open={!!target} loading={busy} danger={target?.is_active} title={target?.is_active ? 'Deactivate account?' : 'Activate account?'} confirmLabel={target?.is_active ? 'Deactivate' : 'Activate'}
        message={target ? (target.is_active ? `${target.email} will be signed out and unable to sign in until reactivated. Their data is kept.` : `${target.email} will be able to sign in again.`) : ''} onConfirm={toggle} onClose={() => setTarget(null)} />
    </>
  )
}
