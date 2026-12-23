import { Button, Card } from '../../components/ui'
import { Facts, Records } from './Shared'
import { time } from './service'
export default function Downloads({ data, open }) {
  const { profiles, downloads, allowance } = data
  function preview(r) {
    open({
      title: r.name,
      body: (
        <Facts
          items={{
            Role: r.role,
            Location: r.location,
            Skills: r.skills.join(', '),
            Experience: r.experience,
          }}
        />
      ),
    })
  }
  return (
    <>
      <Card className="p-5">
        <h2 className="text-lg font-semibold">
          {allowance} organisation credits available
        </h2>
        <p className="text-muted">Only profile downloads use this allowance.</p>
      </Card>
      <Records
        title="Candidate profiles"
        filter
        rows={profiles}
        columns={{
          Candidate: (r) => r.name,
          Role: (r) => r.role,
          Location: (r) => r.location,
          Actions: (r) => (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => preview(r)}>
                Preview
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  open(
                    r.cost > allowance
                      ? {
                          title: 'Insufficient credits',
                          detail:
                            'Contact your organisation owner for more download credits.',
                        }
                      : {
                          title: 'Download profile?',
                          detail:
                            r.name +
                            ' · ' +
                            r.cost +
                            ' credits will be deducted from the organisation allowance.',
                          type: 'download',
                          id: r.id,
                        },
                  )
                }
              >
                Download · {r.cost} credits
              </Button>
            </div>
          ),
        }}
      />
      <Records
        title="Download history"
        filter
        dates
        rows={downloads}
        columns={{
          Candidate: (r) => r.name,
          Downloaded: (r) => time(r.at),
          Credits: (r) => r.cost,
          Profile: (r) => (
            <Button variant="soft" size="sm" onClick={() => preview(r)}>
              Preview
            </Button>
          ),
        }}
      />
    </>
  )
}
