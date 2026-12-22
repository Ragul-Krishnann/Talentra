import { useState } from 'react'
import { Badge, Button, Card, Async, Input, PageHeader } from '../../components/ui'
import { get, put } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { useToast } from '../../context/ToastContext'

function Form({ p, reload }) {
  const toast = useToast()
  const [f, setF] = useState(p)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try { await put('/employer/profile', { company_name: f.company_name, industry: f.industry, website: f.website, location: f.location }); toast.success('Company profile saved.'); reload() }
    catch (err) { setErrors(err.fieldErrors || {}); toast.error(err.message) } finally { setBusy(false) }
  }
  const tone = { verified: 'green', pending: 'orange', rejected: 'red' }[p.verification_status]
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card>
        <form onSubmit={save} className="grid gap-4 p-6 sm:grid-cols-2" noValidate>
          <Input label="Company name" required containerClass="sm:col-span-2" value={f.company_name || ''} onChange={set('company_name')} error={errors.company_name} />
          <Input label="Industry" value={f.industry || ''} onChange={set('industry')} error={errors.industry} />
          <Input label="Location" value={f.location || ''} onChange={set('location')} error={errors.location} />
          <Input label="Website" containerClass="sm:col-span-2" placeholder="https://" value={f.website || ''} onChange={set('website')} error={errors.website} />
          <Input label="Account email" containerClass="sm:col-span-2" value={p.email} disabled />
          <div className="sm:col-span-2"><Button type="submit" loading={busy}>Save changes</Button></div>
        </form>
      </Card>
      <Card className="h-fit p-5">
        <h2 className="text-[15px] font-semibold">Verification</h2>
        <div className="mt-3"><Badge tone={tone}>{p.verification_status[0].toUpperCase() + p.verification_status.slice(1)}</Badge></div>
        <p className="mt-3 text-sm text-muted">
          {p.verification_status === 'verified' ? 'Candidates see a “Verified employer” badge on your jobs.'
            : p.verification_status === 'rejected' ? 'Your verification was rejected, so you can’t publish jobs. Contact support.'
              : 'An administrator reviews new companies. You can draft and publish jobs while you wait.'}
        </p>
      </Card>
    </div>
  )
}
export default function EmployerCompany() {
  useTitle('Company profile')
  const state = useAsync(() => get('/employer/profile'), [])
  return (<><PageHeader title="Company profile" subtitle="This is what candidates see on your job postings." />
    <Async state={state}>{(d) => <Form p={d.profile} reload={state.reload} />}</Async></>)
}
