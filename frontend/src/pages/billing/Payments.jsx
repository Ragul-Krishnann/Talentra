import { Printer } from 'lucide-react'
import { Button } from '../../components/ui'
import { Facts, Records, Status } from './Shared'
import { money, time, date } from './service'
export default function Payments({ data, open }) {
  const { payments, refunds, invoices } = data
  return (
    <>
      <Records
        filter
        dates
        title="Payment history"
        rows={payments}
        columns={{
          Reference: (r) => r.id,
          Date: (r) => time(r.at),
          Description: (r) => r.simulated ? r.name + ' · Simulated' : r.name,
          Amount: (r) => money(r.amount),
          Status: (r) => <Status value={r.status} />,
          Actions: (r) => (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="soft"
                onClick={() =>
                  open({
                    title: 'Payment details',
                    body: (
                      <Facts
                        items={{
                          Reference: r.id,
                          Time: time(r.at),
                          Method: r.method,
                          Description: r.name,
                          Total: money(r.amount),
                          Status: r.status,
                        }}
                      />
                    ),
                  })
                }
              >
                Details
              </Button>
              {r.status === 'Successful' &&
                !refunds.some(
                  (f) => f.payment === r.id && f.status !== 'Rejected',
                ) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      open({
                        title: 'Request refund',
                        type: 'refund',
                        id: r.id,
                        detail: r.id + ' · ' + money(r.amount),
                        body: (
                          <label className="grid gap-2">
                            Reason
                            <input
                              required
                              pattern=".*\S.*"
                              minLength={3}
                              maxLength={200}
                              name="reason"
                            />
                          </label>
                        ),
                      })
                    }
                  >
                    Refund
                  </Button>
                )}
            </div>
          ),
        }}
      />
      <Records
        title="Invoices"
        rows={invoices}
        columns={{
          Invoice: (r) => r.id,
          Issued: (r) => date(r.at),
          Payment: (r) => r.payment,
          Total: (r) => money(r.amount),
          Document: (r) => (
            <Button
              size="sm"
              variant="soft"
              onClick={() =>
                open({
                  title: 'Invoice preview',
                  body: (
                    <>
                      <article className="invoice">
                        <h2 className="text-xl font-semibold">
                          Talentra · {r.id}
                        </h2>
                        <p>{r.notice}</p>
                        <Facts
                          items={{
                            Issued: date(r.at),
                            'Billed to': r.customer,
                            Payment: r.payment,
                            Item: r.name,
                            Subtotal: money(r.amount - r.tax),
                            Tax: money(r.tax),
                            Total: money(r.amount),
                          }}
                        />
                      </article>
                      <Button icon={Printer} onClick={() => window.print()}>
                        Print invoice
                      </Button>
                    </>
                  ),
                })
              }
            >
              Preview
            </Button>
          ),
        }}
      />
      <Records
        title="Refund tracking"
        rows={refunds}
        columns={{
          Request: (r) => r.id,
          Payment: (r) => r.payment,
          Requested: (r) => date(r.at),
          Amount: (r) => money(r.amount),
          Reason: (r) => r.reason,
          Status: (r) => <Status value={r.status} />,
        }}
      />
    </>
  )
}
