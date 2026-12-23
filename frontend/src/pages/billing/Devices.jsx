import { Button, Card } from '../../components/ui'
import { Records, Status, Meter } from './Shared'
import { time } from './service'
export default function Devices({ data, open }) {
  const { devices, sessions, logins, limit } = data
  return (
    <>
      <Card className="p-5">
        <Meter label="Registered devices" used={devices.length} max={limit} />
        {devices.length >= limit && (
          <p className="mt-2 text-amber-800">
            Device limit reached. Revoke an old device to register another.
          </p>
        )}
      </Card>
      <Records
        title="Registered devices"
        rows={devices}
        columns={{
          Device: (r) => r.name,
          Location: (r) => r.location,
          'Last active': (r) => time(r.at),
          Access: (r) =>
            r.current ? (
              <Status value="Current" />
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  open({
                    title: 'Revoke device?',
                    detail: 'End all sessions on ' + r.name + '.',
                    type: 'device',
                    id: r.id,
                    danger: true,
                  })
                }
              >
                Revoke
              </Button>
            ),
        }}
      />
      <Records
        title="Active sessions"
        rows={sessions}
        action={
          <Button
            variant="outline"
            disabled={!sessions.some((s) => !s.current)}
            onClick={() =>
              open({
                title: 'Sign out of other sessions?',
                type: 'others',
                danger: true,
                detail: 'Only this session will stay active.',
              })
            }
          >
            Sign out of other sessions
          </Button>
        }
        columns={{
          Browser: (r) => r.name,
          'Last activity': (r) => time(r.at),
          Session: (r) => <Status value={r.current ? 'Current' : 'Active'} />,
        }}
      />
      <Records
        title="Login history"
        filter
        dates
        rows={logins}
        columns={{
          Device: (r) => r.name,
          Time: (r) => time(r.at),
          Location: (r) => r.location,
          Result: (r) => <Status value={r.status} />,
        }}
      />
    </>
  )
}
