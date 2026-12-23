import { useEffect, useState } from 'react'
import { NavLink, useParams, Navigate } from 'react-router-dom'
import {
  PageHeader,
  EmptyState,
  ErrorState,
  Skeleton,
  Button,
} from '../../components/ui'
import { billingService, money } from './service'
import { Dialog } from './Shared'
import Subscription from './Subscription'
import './billing.css'
import Wallet from './Wallet'
import Payments from './Payments'
import Licences from './Licences'
import Devices from './Devices'
import Downloads from './Downloads'
import Finance from './Finance'
const pages = {
  finance: ['Finance', Finance],
  downloads: ['Downloads', Downloads],
  devices: ['Devices', Devices],
  licences: ['Licences', Licences],
  payments: ['Payments', Payments],
  wallet: ['Wallet', Wallet],
  subscription: ['Subscription', Subscription],
}
const sections = {
  employer: ['subscription', 'payments', 'licences', 'downloads', 'devices'],
  candidate: ['wallet', 'payments', 'devices'],
  recruiter: ['downloads', 'devices'],
  admin: ['finance', 'devices'],
}
export default function Billing({ scope, service = billingService }) {
  const links = sections[scope]
  const { section = links[0] } = useParams()
  if (!links.length) return <EmptyState title="Billing is not connected" />
  if (!links.includes(section))
    return <Navigate replace to={'/' + scope + '/billing'} />
  const [title, Page] = pages[section]
  return (
    <section className="billing">
      <PageHeader
        title={title}
        subtitle={
          scope === 'candidate'
            ? 'Personal account'
            : scope === 'admin'
              ? 'Platform administration'
              : 'Organisation workspace'
        }
      />
      <nav
        aria-label="Account sections"
        className="mb-5 flex flex-wrap gap-5 border-b border-line text-sm"
      >
        {links.map((k) => (
          <NavLink
            key={k}
            to={'/' + scope + '/billing/' + k}
            className={
              'border-b-2 pb-3 ' +
              (section === k
                ? 'border-brand font-medium text-brand-600'
                : 'border-transparent text-muted hover:text-ink')
            }
          >
            {pages[k][0]}
          </NavLink>
        ))}
      </nav>
      <Content key={scope + section} {...{ Page, scope, service }} />
    </section>
  )
}
function Content({ Page, scope, service }) {
  const [data, set] = useState(),
    [error, fail] = useState(),
    [retry, reload] = useState(0),
    [action, open] = useState(null),
    [busy, wait] = useState(false),
    [message, notify] = useState(''),
    [problem, warn] = useState('')
  useEffect(() => {
    let live = true
    service
      .read(scope)
      .then((d) => {
        if (live) set(d)
      })
      .catch((e) => {
        if (live) fail(e)
      })
    return () => {
      live = false
    }
  }, [service, scope, retry])
  if (error)
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          fail(null)
          reload(retry + 1)
        }}
      />
    )
  if (data === undefined) return <Skeleton className="h-64" />
  if (!data)
    return (
      <EmptyState
        title={
          service === billingService
            ? 'This service is not connected yet'
            : 'No records yet'
        }
      />
    )
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    wait(true)
    try {
      const { type, id, cycle, amount } = action
      const result = await service.execute(scope, {
        type,
        id,
        cycle,
        amount,
        ...fields,
      }, action.requestKey)
      set(result.data)
      notify(result.message)
      open(null)
    } catch (e) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 text-sm">
      {message && (
        <p role="status" className="rounded-xl bg-blue-50 p-3 text-blue-900">
          {message}
        </p>
      )}
      <Page
        data={data}
        open={(a) => {
          warn('')
          notify('')
          open({ ...a, requestKey: crypto.randomUUID() })
        }}
      />
      {action && (
        <Dialog title={action.title} close={() => !busy && open(null)}>
          <form onSubmit={submit} className="grid gap-4">
            {action.detail && <p>{action.detail}</p>}
            {action.body}
            {action.amount != null && (
              <>
                <strong>Checkout · {money(action.amount)}</strong>
                <label>
                  Payment method{' '}
                  <select name="method">
                    <option>UPI</option>
                    <option>Card</option>
                    <option>Net banking</option>
                  </select>
                </label>
                <p>Simulation only. No money will be charged.</p>
              </>
            )}
            {problem && (
              <p role="alert" className="text-red-700">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => open(null)}
              >
                {action.type ? 'Back' : 'Close'}
              </Button>
              {action.type && (
                <Button
                  type="submit"
                  loading={busy}
                  variant={action.danger ? 'danger' : 'primary'}
                >
                  {action.amount != null ? 'Confirm payment' : 'Confirm'}
                </Button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}
