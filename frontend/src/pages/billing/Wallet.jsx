import { useState } from 'react'
import { Plus, Coins, WalletCards, ArrowUpRight } from 'lucide-react'
import { Button, Card, StatCard } from '../../components/ui'
import { Status, Records, Facts } from './Shared'
import { time, money } from './service'
export default function Wallet({ data, open }) {
  const { wallet: w, transactions } = data
  const [amount, set] = useState('500')
  const credits = Math.floor((Number(amount) * 100) / w.unit)
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          icon={WalletCards}
          label="Wallet value"
          value={money(w.balance * w.unit)}
        />
        <StatCard icon={Coins} label="Available credits" value={w.balance} />
        <StatCard icon={ArrowUpRight} label="Credits consumed" value={w.used} />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            open({
              title: 'Recharge wallet',
              type: 'recharge',
              amount: Number(amount) * 100,
              detail: credits + ' personal credits',
            })
          }}
        >
          <label className="grid gap-2">
            Recharge amount (₹)
            <input
              type="number"
              min="1"
              max="50000"
              required
              value={amount}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <Button
            icon={Plus}
            type="submit"
            disabled={!credits || (Number(amount) * 100) % w.unit !== 0}
          >
            Add {credits || 0} credits
          </Button>
        </form>
        <Button
          variant="outline"
          onClick={() =>
            open(
              w.balance < w.cost
                ? {
                    title: 'Insufficient balance',
                    detail: 'Recharge your wallet to use this benefit.',
                  }
                : {
                    title: 'Use ' + w.cost + ' credits?',
                    detail:
                      w.benefit +
                      ' · ' +
                      (w.balance - w.cost) +
                      ' credits remaining after use.',
                    type: 'consume',
                    id: w.offer,
                  },
            )
          }
        >
          {w.benefit} · {w.cost} credits
        </Button>
      </Card>
      <Records
        filter
        dates
        title="Credit transactions"
        rows={transactions}
        columns={{
          Activity: (r) => r.name,
          Date: (r) => time(r.at),
          Type: (r) => <Status value={r.status} />,
          Credits: (r) => (
            <strong className={r.delta > 0 ? 'text-green-700' : 'text-red-700'}>
              {r.delta > 0 ? '+' : ''}
              {r.delta}
            </strong>
          ),
          Details: (r) => (
            <Button
              size="sm"
              variant="soft"
              onClick={() =>
                open({
                  title: 'Transaction details',
                  body: (
                    <Facts
                      items={{
                        Reference: r.id,
                        Description: r.name,
                        Time: time(r.at),
                        Change: r.delta,
                        'Closing balance': r.balance,
                      }}
                    />
                  ),
                })
              }
            >
              View
            </Button>
          ),
        }}
      />
    </>
  )
}
