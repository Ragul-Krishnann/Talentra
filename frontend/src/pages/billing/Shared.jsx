import { useState, useRef, useEffect } from 'react'
import { X, Search } from 'lucide-react'
import {
  Button,
  Card,
  Table,
  Th,
  Td,
  EmptyState,
  Badge,
} from '../../components/ui'
export function Status({ value }) {
  const tone = {
    Active: 'green',
    Successful: 'green',
    Approved: 'green',
    Credit: 'green',
    Failed: 'red',
    Debit: 'red',
    Rejected: 'red',
    Expired: 'red',
    Suspended: 'orange',
    Pending: 'orange',
    Refunded: 'purple',
    Current: 'blue',
  }[value]
  return <Badge tone={tone}>{value}</Badge>
}
export function Meter({ label, used, max }) {
  return (
    <div>
      <div className="mb-2 flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <strong>
          {used} / {max}
        </strong>
      </div>
      <progress
        className="h-2 w-full overflow-hidden rounded-full"
        aria-label={label}
        value={used}
        max={max || 1}
      />
    </div>
  )
}
export function Panel({ title, action, children }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  )
}
export function Records({
  title,
  rows,
  columns,
  dates = false,
  filter = false,
  action,
}) {
  const [q, query] = useState(''),
    [status, pick] = useState(''),
    [from, start] = useState(''),
    [to, end] = useState('')
  const list = rows.filter((r) => {
    const day = new Date(r.at).toLocaleDateString('sv-SE')
    return (
      (!status || r.status === status) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      Object.values(r).join(' ').toLowerCase().includes(q.trim().toLowerCase())
    )
  })
  return (
    <Panel title={title} action={action}>
      {filter && (
        <div className="flex flex-wrap items-center gap-2 px-5 pb-4 text-xs">
          <label className="flex min-w-0 items-center gap-2">
            <Search size={16} />
            <input
              type="search"
              aria-label={'Search ' + title}
              placeholder="Search records"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          {rows.some((r) => r.status) && (
            <select
              aria-label="Status"
              value={status}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">All statuses</option>
              {[...new Set(rows.map((r) => r.status))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          {dates && (
            <>
              <label>
                From{' '}
                <input
                  type="date"
                  max={to}
                  value={from}
                  onChange={(e) => start(e.target.value)}
                />
              </label>
              <label>
                To{' '}
                <input
                  type="date"
                  min={from}
                  value={to}
                  onChange={(e) => end(e.target.value)}
                />
              </label>
            </>
          )}
          {(q || status || from || to) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                query('')
                pick('')
                start('')
                end('')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      )}
      {list.length ? (
        <Table>
          <thead className="bg-slate-50">
            <tr>
              {Object.keys(columns).map((k) => (
                <Th key={k}>{k}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr className="hover:bg-slate-50" key={r.id}>
                {Object.entries(columns).map(([k, render]) => (
                  <Td key={k}>{render(r)}</Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState
          title={rows.length ? 'No matching records' : 'No records yet'}
        />
      )}
    </Panel>
  )
}
export function Dialog({ title, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className="billing m-auto w-[min(92vw,500px)] rounded-2xl bg-white p-6 text-sm shadow-pop backdrop:bg-black/40"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button variant="ghost" size="sm" aria-label="Close" onClick={close}>
          <X size={18} />
        </Button>
      </div>
      {children}
    </dialog>
  )
}
export function Facts({ items }) {
  return (
    <dl>
      {Object.entries(items).map(([label, value]) => (
        <div
          key={label}
          className="flex flex-wrap justify-between gap-2 border-b border-line py-3"
        >
          <dt className="text-muted">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
