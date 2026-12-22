import { useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { Async, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Table, Td, Th } from '../../components/ui'
import { get, post } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { useToast } from '../../context/ToastContext'

const BLANK = { first_name: '', last_name: '', email: '', phone: '', password: '', organisation_id: '' }

export default function AdminRecruiters() {
  useTitle('Recruiters')
  const toast = useToast()
  const state = useAsync(() => get('/admin/recruiters'), [])
  const orgs = useAsync(() => get('/admin/organisations'), [])
  const [open, setOpen] = useState(false); const [f, setF] = useState(BLANK); const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const create = async () => {
    setBusy(true); setErrors({})
    try { await post('/admin/recruiters', { ...f, organisation_id: f.organisation_id ? Number(f.organisation_id) : null }); toast.success('Recruiter account created.'); setOpen(false); setF(BLANK); state.reload() }
    catch (e) { setErrors(e.fieldErrors || {}); toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="Recruiters" subtitle="Recruiters belong to an existing organisation and are created by administrators."
        actions={<Button icon={Plus} onClick={() => setOpen(true)}>Add recruiter</Button>} />
      <Card><Async state={state}>{(d) => d.recruiters.length === 0 ? <EmptyState icon={Users} title="No recruiters yet" message="Create the first recruiter account." /> : (
        <Table><thead><tr><Th>Recruiter</Th><Th>Organisation</Th><Th>Status</Th></tr></thead>
          <tbody>{d.recruiters.map((r) => <tr key={r.id}><Td><p className="font-medium">{r.first_name} {r.last_name}</p><p className="text-xs text-muted">{r.email}</p></Td><Td className="text-muted">{r.organisation_name}</Td><Td><Badge tone={r.is_active ? 'green' : 'red'}>{r.is_active ? 'Active' : 'Deactivated'}</Badge></Td></tr>)}</tbody></Table>)}</Async></Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Add recruiter"
        footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={create} loading={busy}>Create account</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required value={f.first_name} onChange={set('first_name')} error={errors.first_name} />
          <Input label="Last name" value={f.last_name} onChange={set('last_name')} error={errors.last_name} />
          <Input label="Email" type="email" required containerClass="sm:col-span-2" value={f.email} onChange={set('email')} error={errors.email} />
          <Input label="Phone" value={f.phone} onChange={set('phone')} error={errors.phone} />
          <Select label="Organisation" required value={f.organisation_id} onChange={set('organisation_id')} error={errors.organisation_id}><option value="">Choose…</option>{(orgs.data?.organisations || []).map((o) => <option key={o.id} value={o.id}>{o.organisation_name}</option>)}</Select>
          <Input label="Temporary password" type="password" required containerClass="sm:col-span-2" value={f.password} onChange={set('password')} error={errors.password} hint="At least 8 characters with a letter and a number. Share it securely." />
        </div>
      </Modal>
    </>
  )
}
