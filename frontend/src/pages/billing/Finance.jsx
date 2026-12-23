import { useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import { IndianRupee, Layers, Undo2 } from 'lucide-react'
import { StatCard, Button } from '../../components/ui'
import { Panel, Records, Status } from './Shared'
import { date, money, cycles } from './service'
export default function Finance({ data, open }) {
  const [period, set] = useState(6),
    [tab, pick] = useState('Payments'),
    [metric, change] = useState('Revenue')
  const {
    payments,
    subscriptions,
    licences,
    transactions,
    plans,
    refunds,
    months,
  } = data
  const series = months.slice(-period).map((month) => {
    const paid = payments.filter(
      (p) => p.at.startsWith(month) && p.status === 'Successful',
    )
    return {
      month,
      Revenue: paid.reduce((sum, r) => sum + r.amount, 0) / 100,
      Payments: paid.length,
    }
  })
  const edit = (p) =>
    open({
      title: p ? 'Edit plan' : 'New plan',
      type: 'plan',
      id: p?.id,
      body: (
        <>
          <label>
            Plan name{' '}
            <input name="name" required maxLength={40} defaultValue={p?.name} />
          </label>
          {cycles.map((c) => (
            <label key={c}>
              {c} (₹){' '}
              <input
                required
                type="number"
                min="1"
                max="10000000"
                step=".01"
                name={c}
                defaultValue={p ? p.prices[c] / 100 : ''}
              />
            </label>
          ))}
          <label>
            Availability{' '}
            <select name="enabled" defaultValue={String(p?.enabled ?? true)}>
              <option value="true">Published</option>
              <option value="false">Hidden</option>
            </select>
          </label>
        </>
      ),
    })
  const status = (r) => <Status value={r.status} />
  const tables = {
    Payments: [
      payments,
      {
        Reference: (r) => r.id,
        Account: (r) => r.simulated ? r.account + ' · Simulated' : r.account,
        Date: (r) => date(r.at),
        Amount: (r) => money(r.amount),
        Status: status,
      },
    ],
    Refunds: [
      refunds,
      {
        Payment: (r) => r.payment,
        Amount: (r) => money(r.amount),
        Reason: (r) => r.reason,
        Status: status,
        Review: (r) =>
          r.status === 'Pending' && r.simulated !== false ? (
            <div className="flex gap-2">
              {['Approve', 'Reject'].map((a) => (
                <Button
                  key={a}
                  size="sm"
                  variant={a === 'Approve' ? 'soft' : 'outline'}
                  onClick={() =>
                    open({
                      title: a + ' refund?',
                      type: a.toLowerCase(),
                      id: r.id,
                      detail: r.payment + ' · ' + money(r.amount),
                      danger: a === 'Reject',
                    })
                  }
                >
                  {a}
                </Button>
              ))}
            </div>
          ) : (
            'Reviewed'
          ),
      },
    ],
    Subscriptions: [
      subscriptions,
      {
        Organisation: (r) => r.name,
        Plan: (r) => r.plan,
        Expiry: (r) => r.until ? date(r.until) : 'Open-ended',
        Status: status,
      },
    ],
    Licences: [
      licences,
      {
        Organisation: (r) => r.name,
        Seats: (r) => r.used + ' / ' + r.max,
        Expiry: (r) => r.until ? date(r.until) : 'Open-ended',
        Status: status,
      },
    ],
    Wallets: [
      transactions,
      {
        Wallet: (r) => r.wallet,
        Activity: (r) => r.name,
        Date: (r) => date(r.at),
        Credits: (r) => r.delta,
        Type: status,
      },
    ],
    Plans: [
      plans,
      {
        Plan: (r) => r.name,
        ...Object.fromEntries(
          cycles.map((c) => [c, (r) => money(r.prices[c])]),
        ),
        Visibility: (r) => (r.enabled ? 'Published' : 'Hidden'),
        Actions: (r) => (
          <Button size="sm" variant="soft" onClick={() => edit(r)}>
            Edit
          </Button>
        ),
      },
    ],
  }
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label={'Revenue incl. simulations · ' + period + ' months'}
          value={money(
            Math.round(series.reduce((s, r) => s + r.Revenue, 0) * 100),
          )}
          icon={IndianRupee}
        />
        <StatCard
          label="Active subscriptions"
          value={subscriptions.filter((r) => r.status === 'Active').length}
          icon={Layers}
          tone="purple"
        />
        <StatCard
          label="Pending refunds"
          value={refunds.filter((r) => r.status === 'Pending').length}
          icon={Undo2}
          tone="orange"
        />
      </div>
      <Panel
        title="Successful payments"
        action={
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Metric"
              value={metric}
              onChange={(e) => change(e.target.value)}
            >
              <option>Revenue</option>
              <option>Payments</option>
            </select>
            <select
              aria-label="Period"
              value={period}
              onChange={(e) => set(Number(e.target.value))}
            >
              {[3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  Last {n} months
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="px-4 pb-4">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={series}>
              <CartesianGrid vertical={false} stroke="#edf1f6" />
              <XAxis dataKey="month" fontSize={11} />
              <YAxis
                width={70}
                fontSize={11}
                unit={metric === 'Revenue' ? ' ₹' : ''}
              />
              <Tooltip />
              <Bar
                dataKey={metric}
                fill="#2b7fff"
                radius={[6, 6, 0, 0]}
                maxBarSize={68}
              />
            </BarChart>
          </ResponsiveContainer>
          <details>
            <summary>View monthly values</summary>
            {series.map((r) => (
              <p key={r.month}>
                {r.month} ·{' '}
                {metric === 'Revenue'
                  ? money(Math.round(r.Revenue * 100))
                  : r.Payments}
              </p>
            ))}
          </details>
        </div>
      </Panel>
      <div className="flex flex-wrap gap-2">
        {Object.keys(tables).map((k) => (
          <Button
            key={k}
            size="sm"
            variant={tab === k ? 'dark' : 'outline'}
            onClick={() => pick(k)}
          >
            {k}
          </Button>
        ))}
      </div>
      <Records
        key={tab}
        title={tab}
        filter
        dates={['Payments', 'Wallets', 'Refunds'].includes(tab)}
        rows={tables[tab][0]}
        columns={tables[tab][1]}
        action={
          tab === 'Plans' && <Button onClick={() => edit()}>New plan</Button>
        }
      />
    </>
  )
}
