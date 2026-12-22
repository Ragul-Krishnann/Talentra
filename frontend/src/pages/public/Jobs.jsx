import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PublicPage from '../../components/PublicPage'
import JobBrowser, { UrlSearchPill } from '../../components/JobBrowser'
import { JobDetailView } from '../../components/JobParts'
import { Sparkle } from '../../components/Brand'
import { Async, Loading } from '../../components/ui'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'
import { useAuth } from '../../context/AuthContext'

export function JobsPage() {
  useTitle('Find jobs')
  return (
    <PublicPage hero={
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-6 sm:px-8">
        <h1 className="text-3xl font-medium tracking-tight text-white sm:text-4xl">Find your dream job here<Sparkle size={30} className="ml-2 inline-block -translate-y-1.5" /></h1>
        <p className="mt-2 text-sm text-white/55">Live openings from verified employers.</p>
        <UrlSearchPill className="mt-7 max-w-4xl" />
      </section>
    }>
      <JobBrowser basePath="/jobs" />
    </PublicPage>
  )
}

export function PublicJobDetail() {
  const { id } = useParams()
  const { loading: authLoading } = useAuth()
  const state = useAsync(() => get(`/jobs/${id}`), [id, authLoading])
  const navigate = useNavigate()
  const [params] = useSearchParams()
  useTitle(state.data?.job?.title)
  return (
    <PublicPage>
      {authLoading ? <Loading /> : (
        <Async state={state}>
          {(d) => <JobDetailView job={d.job} backTo={`/jobs${params.toString() ? `?${params}` : ''}`} onApplied={() => { state.reload(); navigate(0) }} />}
        </Async>
      )}
    </PublicPage>
  )
}
