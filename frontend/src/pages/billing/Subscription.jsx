import { useState } from 'react'
import { Layers, Check, CalendarDays } from 'lucide-react'
import { Button, Card, Badge } from '../../components/ui'
import { Meter, Records, Status } from './Shared'
import { cycles, date, money } from './service'
export default function Subscription({ data, open }) {
  const { subscription: s, plans, history } = data
  const [cycle, set] = useState(s?.cycle || cycles[0])
  const current = plans.find((p) => p.id === s?.plan)
  const active = s?.status === 'Active'
  const remaining = Math.ceil(
    (Date.parse(s?.until) - Date.parse(data.asOf)) / 86400000,
  )
  const choose = (p, period, label) =>
    open({
      title: label + ' · ' + p.name,
      type: 'subscribe',
      id: p.id,
      cycle: period,
      amount: p.prices[period],
      detail:
        period +
        ' billing · ' +
        p.name +
        (p.limits['Team seats'] < (s?.usage['Team seats'] || 0)
          ? ' · Release extra seats before downgrading.'
          : ''),
    })
  return (
    <>
      {current ? <Card className="grid gap-6 p-6 xl:grid-cols-2">
        <div>
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-brand-50 p-3 text-brand-600">
              <Layers />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                Current plan
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-semibold">{current.name}</h2>
                <Status value={s.status} />
              </div>
            </div>
          </div>
          <p className="my-4 flex items-center gap-2 text-sm">
            <CalendarDays size={16} />
            {money(current.prices[s.cycle])} · {s.cycle} ·{' '}
            {s.status === 'Expired' ? 'Expired' : 'Term ends'} {date(s.until)}
          </p>
          {remaining >= 0 && remaining <= 7 && (
            <p className="mb-3 text-xs font-medium text-amber-800">
              Term expires{' '}
              {remaining === 0 ? 'today' : 'in ' + remaining + ' days'}. Review
              your renewal.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="dark"
              onClick={() =>
                choose(current, s.cycle, active ? 'Renew' : 'Reactivate')
              }
            >
              {active ? 'Renew plan' : 'Reactivate'}
            </Button>
            {active && (
              <Button
                variant="outline"
                onClick={() =>
                  open({
                    title: 'Cancel subscription?',
                    type: 'cancel',
                    danger: true,
                    detail:
                      'Stop renewal. Access continues until ' +
                      date(s.until) +
                      '.',
                  })
                }
              >
                Cancel plan
              </Button>
            )}
          </div>
        </div>
        <div className="grid content-center gap-4">
          {Object.entries(s.usage).map(([k, v]) => (
            <Meter key={k} label={k} used={v} max={current.limits[k]} />
          ))}
        </div>
      </Card> : <Card className="p-6">
        {plans.some(p => p.enabled) ? 'Choose your first plan to activate a team licence.' : 'No plans published yet. Ask an administrator to add one.'}
      </Card>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Compare plans</h2>
        <div className="flex rounded-full bg-white p-1 shadow-card">
          {cycles.map((c) => (
            <Button
              size="sm"
              key={c}
              aria-pressed={cycle === c}
              variant={cycle === c ? 'dark' : 'ghost'}
              onClick={() => set(c)}
            >
              {c}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans
          .filter((p) => p.enabled || p === current)
          .map((p) => {
            const same = current && p === current && cycle === s.cycle && active
            const label = !current ? 'Subscribe' :
              p === current
                ? active
                  ? 'Change cycle'
                  : 'Reactivate'
                : p.rank > current.rank
                  ? 'Upgrade'
                  : 'Downgrade'
            return (
              <Card
                key={p.id}
                className={
                  'flex flex-col gap-4 p-5 ' +
                  (p === current ? 'ring-2 ring-brand' : '')
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h3 className="font-semibold">{p.name}</h3>
                  {p === current && <Badge tone="blue">Current</Badge>}
                </div>
                <p className="text-2xl font-semibold">
                  {money(p.prices[cycle])}
                  <span className="text-xs font-normal text-muted">
                    {' '}
                    / {['month', 'quarter', 'year'][cycles.indexOf(cycle)]}
                  </span>
                </p>
                <ul className="flex-1 space-y-2 text-sm">
                  {[
                    ...Object.entries(p.limits).map(
                      ([k, v]) => v + ' ' + k.toLowerCase(),
                    ),
                    ...p.features,
                  ].map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check size={17} className="shrink-0 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  variant={!current || p.rank > current.rank ? 'primary' : 'outline'}
                  disabled={same || !p.enabled}
                  onClick={() => choose(p, cycle, label)}
                >
                  {same ? 'Current plan' : label}
                </Button>
              </Card>
            )
          })}
      </div>
      <Records
        title="Subscription history"
        rows={history}
        columns={{
          Date: (r) => date(r.at),
          Plan: (r) => r.name,
          Cycle: (r) => r.cycle,
          Status: (r) => <Status value={r.status} />,
        }}
      />
    </>
  )
}
