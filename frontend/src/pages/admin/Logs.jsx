import { useState } from 'react'
import { Async, Badge, Card, EmptyState, PageHeader, Pagination, Select, Table, Tabs, Td, Th } from '../../components/ui'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { formatDateTime } from '../../lib/format'

const ACTIONS = ['LOGIN', 'LOGOUT', 'REGISTER', 'CREATE', 'UPDATE', 'DELETE', 'STATUS', 'APPLY', 'WITHDRAW', 'VERIFY', 'ASSIGN', 'ACTIVATE', 'DEACTIVATE']

export default function AdminLogs() {
  useTitle('Logs')
  const [tab, setTab] = useState('audit')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const audit = useAsync(() => (tab === 'audit' ? get('/admin/audit-logs', { action: action || undefined, page }) : null), [tab, action, page])
  const errors = useAsync(() => (tab === 'errors' ? get('/admin/error-logs', { page }) : null), [tab, page])
  return (
    <>
      <PageHeader title="Audit & error logs" subtitle="Who did what, and what went wrong." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={(t) => { setTab(t); setPage(1) }} tabs={[{ value: 'audit', label: 'Audit log' }, { value: 'errors', label: 'Error log' }]} />
        {tab === 'audit' && <Select aria-label="Action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} className="!h-10 min-w-40 !rounded-full"><option value="">All actions</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</Select>}
      </div>
      <Card>
        {tab === 'audit' ? (
          <Async state={audit}>{(d) => !d || d.logs.length === 0 ? <EmptyState title="No audit entries" message="Actions such as sign-ins, job changes and status updates are recorded here." /> : (
            <><Table><thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th><Th>IP</Th></tr></thead>
              <tbody>{d.logs.map((l) => <tr key={l.id}><Td className="whitespace-nowrap text-muted">{formatDateTime(l.created_at)}</Td><Td>{l.user_email || <span className="text-muted">system</span>}</Td><Td><Badge tone="blue">{l.action}</Badge></Td>
                <Td className="text-muted">{l.entity_name ? `${l.entity_name}${l.entity_id ? ` #${l.entity_id}` : ''}` : '–'}</Td><Td className="max-w-xs truncate font-mono text-xs text-muted" title={l.details ? JSON.stringify(l.details) : ''}>{l.details ? JSON.stringify(l.details) : '–'}</Td><Td className="text-muted">{l.ip_address || '–'}</Td></tr>)}</tbody></Table>
              <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
        ) : (
          <Async state={errors}>{(d) => !d || d.logs.length === 0 ? <EmptyState title="No errors recorded" message="Unexpected server errors are logged here. None so far." /> : (
            <><Table><thead><tr><Th>When</Th><Th>Code</Th><Th>Message</Th><Th>Source</Th><Th>User</Th></tr></thead>
              <tbody>{d.logs.map((l) => <tr key={l.id}><Td className="whitespace-nowrap text-muted">{formatDateTime(l.created_at)}</Td><Td>{l.error_code ? <Badge tone="red">{l.error_code}</Badge> : '–'}</Td><Td className="max-w-md">{l.error_message}</Td><Td className="font-mono text-xs text-muted">{l.source || '–'}</Td><Td className="text-muted">{l.user_email || '–'}</Td></tr>)}</tbody></Table>
              <Pagination pagination={d.pagination} onPage={setPage} /></>)}</Async>
        )}
      </Card>
    </>
  )
}
