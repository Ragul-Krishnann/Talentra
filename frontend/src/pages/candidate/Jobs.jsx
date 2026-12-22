import { useParams } from 'react-router-dom'
import JobBrowser, { UrlSearchPill } from '../../components/JobBrowser'
import { JobDetailView } from '../../components/JobParts'
import { Async, PageHeader } from '../../components/ui'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'

export default function CandidateJobs() {
  useTitle('Find jobs')
  return (
    <>
      <div className="mb-7 rounded-[1.75rem] bg-ink p-6 sm:p-8">
        <h1 className="mb-5 text-2xl font-medium tracking-tight text-white sm:text-3xl">Find your dream job here</h1>
        <UrlSearchPill />
      </div>
      <JobBrowser basePath="/candidate/jobs" />
    </>
  )
}

export function CandidateJobDetail() {
  const { id } = useParams()
  const state = useAsync(() => get(`/jobs/${id}`), [id])
  useTitle(state.data?.job?.title)
  return (
    <>
      <PageHeader title="Job details" />
      <Async state={state}>{(d) => <JobDetailView job={d.job} backTo="/candidate/jobs" onApplied={state.reload} />}</Async>
    </>
  )
}
