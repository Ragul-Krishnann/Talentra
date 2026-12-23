import { Button, Card } from '../../components/ui'
import { Records, Status, Meter, Facts } from './Shared'
import { date } from './service'
export default function Licences({ data, open }) {
  const { licence: l, members } = data
  if (!l) return <Card className="p-5">Choose a subscription to activate your licence.</Card>
  const used = members.filter((r) => r.seat).length
  const full = used >= l.max
  return (
    <>
      <Card className="grid items-center gap-6 p-6 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-semibold">
            {l.name} <Status value={l.status} />
          </h2>
          <Facts
            items={{
              Validity: date(l.start) + ' – ' + date(l.until),
              'Available seats': l.max - used,
              'Devices per user': l.devices,
            }}
          />
        </div>
        <div>
          <Meter label="Assigned seats" used={used} max={l.max} />
          {(full || l.status !== 'Active') && (
            <p role="alert" className="text-amber-800">
              {full
                ? 'Seat limit reached. Revoke a seat before assigning another.'
                : 'Licence inactive. Contact the organisation owner.'}
            </p>
          )}
        </div>
      </Card>
      <Records
        title="Organisation members"
        filter
        rows={members}
        action={
          <Button
            onClick={() =>
              open({
                title: 'Add organisation recruiter',
                type: 'invite',
                body: (
                  <label>
                    Existing recruiter email <input required type="email" name="email" />
                  </label>
                ),
              })
            }
          >
            Add organisation recruiter
          </Button>
        }
        columns={{
          Member: (r) => r.name,
          Email: (r) => r.email,
          Role: (r) => r.role,
          Seat: (r) => <Status value={r.seat ? 'Active' : 'Unassigned'} />,
          Actions: (r) =>
            r.locked ? (
              'Owner'
            ) : (
              <div className="flex gap-2">
                {[r.seat ? 'Revoke' : 'Assign', 'Remove'].map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant={a === 'Remove' ? 'outline' : 'soft'}
                    disabled={a === 'Assign' && (full || l.status !== 'Active')}
                    onClick={() =>
                      open({
                        title: a + (a === 'Remove' ? ' member?' : ' seat?'),
                        type: a.toLowerCase(),
                        id: r.id,
                        danger: a !== 'Assign',
                        detail:
                          r.email +
                          (a === 'Remove' && r.seat
                            ? ' · This also releases the seat.'
                            : ''),
                      })
                    }
                  >
                    {a}
                  </Button>
                ))}
              </div>
            ),
        }}
      />
    </>
  )
}
