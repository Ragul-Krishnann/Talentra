import { useNavigate, Link } from 'react-router-dom'
import { useState } from 'react'
import { Building2, ClipboardCheck, FileSearch, Mail, MapPin, Search, UserRound, Users } from 'lucide-react'
import PublicPage from '../../components/PublicPage'
import { SearchPill } from '../../components/JobBrowser'
import { JobCard, JobCardSkeleton } from '../../components/JobParts'
import { Sparkle, Starburst } from '../../components/Brand'
import { Button, Card } from '../../components/ui'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { useAuth } from '../../context/AuthContext'

function Hero() {
  const navigate = useNavigate()
  const [q, setQ] = useState({ q: '', location: '' })
  const go = () => {
    const p = new URLSearchParams()
    if (q.q.trim()) p.set('q', q.q.trim())
    if (q.location.trim()) p.set('location', q.location.trim())
    navigate(`/jobs${p.toString() ? `?${p}` : ''}`)
  }
  return (
    <section className="relative mx-auto max-w-7xl px-5 pb-16 pt-10 sm:px-8 sm:pt-16">
      <Starburst className="pointer-events-none absolute right-6 top-0 hidden w-60 opacity-95 lg:block xl:right-16 xl:w-72" />
      <h1 className="relative max-w-4xl text-4xl font-medium leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-6xl">
        Find your dream job here
        <Sparkle size={44} className="ml-3 inline-block -translate-y-2 text-white" />
      </h1>
      <p className="relative mt-5 max-w-xl text-base leading-relaxed text-white/60">
        Browse live openings from verified employers, apply in a minute and follow every application from one place.
      </p>
      <SearchPill {...q} onChange={(p) => setQ((s) => ({ ...s, ...p }))} onSubmit={go} className="relative mt-10 max-w-4xl" />
    </section>
  )
}

const FEATURES = [
  { id: 'candidates', icon: UserRound, title: 'For candidates', points: ['Build one profile with education, experience and skills', 'Search by title, company, skill, city, job type and salary', 'Apply with an optional cover letter and track every status', 'Get notified when an employer updates your application'] },
  { id: 'employers', icon: Building2, title: 'For employers', points: ['Draft, publish, pause and close job postings', 'See every applicant with their skills and background', 'Move applicants from reviewing to hired in one click', 'Keep your company profile and verification up to date'] },
  { id: 'recruiters', icon: Users, title: 'For recruiters', points: ['Search the talent pool by name, skill and location', 'Work the jobs assigned to your organisation', 'Run sourcing requests and submit candidates', 'Review applications within your permitted scope'] },
]

export default function Home() {
  useTitle('Find your dream job')
  const { user } = useAuth()
  const stats = useAsync(() => get('/public/stats'), [])
  const s = stats.data?.stats
  const numbers = [
    ['Open jobs', s?.open_jobs], ['Verified employers', s?.employers], ['Candidate profiles', s?.candidates], ['Applications submitted', s?.applications],
  ]
  return (
    <PublicPage hero={<Hero />}>
      <section aria-label="Platform statistics" className="-mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {numbers.map(([label, v]) => (
          <Card key={label} className="p-5">
            <p className="text-3xl font-semibold tracking-tight">{v == null ? <span className="inline-block h-8 w-20 animate-pulse rounded bg-slate-200/70" /> : v.toLocaleString()}</p>
            <p className="mt-1 text-sm text-muted">{label}</p>
          </Card>
        ))}
      </section>

      <section className="mt-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">Latest openings</h2>
          <Link to="/jobs"><Button variant="outline">Browse all jobs</Button></Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {!stats.data ? Array.from({ length: 6 }, (_, i) => <JobCardSkeleton key={i} />)
            : stats.data.latest_jobs.map((j) => <JobCard key={j.id} job={j} to={`/jobs/${j.id}`} />)}
        </div>
        {stats.error && <p className="mt-4 text-sm text-rose-600">{stats.error.message}</p>}
      </section>

      <section className="mt-20 grid gap-5 lg:grid-cols-3">
        {FEATURES.map(({ id, icon: Icon, title, points }) => (
          <Card key={id} id={id} className="scroll-mt-8 p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-white"><Icon size={20} /></span>
            <h3 className="mt-5 text-lg font-semibold">{title}</h3>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              {points.map((p) => <li key={p} className="flex gap-2.5"><ClipboardCheck size={16} className="mt-0.5 shrink-0 text-brand" />{p}</li>)}
            </ul>
          </Card>
        ))}
      </section>

      <section id="about" className="mt-20 scroll-mt-8 grid items-center gap-8 rounded-[2rem] bg-ink p-8 text-white sm:p-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <Sparkle size={30} className="text-brand" />
          <h2 className="mt-5 text-3xl font-medium tracking-tight">Hiring works better when everyone sees the same picture</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/65">
            Talentra puts candidates, employers and recruiters on one platform, so a status change by an employer shows up for the candidate straight away and recruiters work from the same live data as everyone else.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {[[FileSearch, 'Transparent status tracking'], [ClipboardCheck, 'Duplicate applications blocked'], [Building2, 'Verified employer badges'], [Users, 'Role-based access for every team']].map(([I, t]) => (
            <div key={t} className="rounded-2xl bg-ink-2 p-4"><I size={18} className="text-brand" /><p className="mt-3 text-white/85">{t}</p></div>
          ))}
        </div>
      </section>

      <section id="contact" className="mt-20 scroll-mt-8 grid gap-6 rounded-card bg-white p-8 shadow-card sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Questions or feedback?</h2>
          <p className="mt-2 max-w-lg text-sm text-muted">Reach the Talentra team any time. We answer hiring, account and verification questions.</p>
          <p className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <a href="mailto:support@talentra.com" className="inline-flex items-center gap-2 text-brand-600 hover:underline"><Mail size={16} />support@talentra.com</a>
            <span className="inline-flex items-center gap-2 text-muted"><MapPin size={16} />Chennai, India</span>
          </p>
        </div>
        {!user && <div className="flex gap-2"><Link to="/register"><Button size="lg">Create an account</Button></Link><Link to="/jobs"><Button size="lg" variant="outline" icon={Search}>Browse jobs</Button></Link></div>}
      </section>
    </PublicPage>
  )
}
