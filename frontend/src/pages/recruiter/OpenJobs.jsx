import { useParams } from 'react-router-dom'
import JobBrowser, { UrlSearchPill } from '../../components/JobBrowser'
import { JobDetailView } from '../../components/JobParts'
import { Async, PageHeader } from '../../components/ui'
import { get } from '../../lib/api'
import { useAsync, useTitle } from '../../lib/hooks'

export default function RecruiterOpenJobs() {
  useTitle('Open jobs')
  return (
    <>
      <PageHeader title="Open jobs" subtitle="Live opportunities on the platform, useful when sourcing candidates." />
      <div className="mb-7"><UrlSearchPill /></div>
      <JobBrowser basePath="/recruiter/open-jobs" title="All open jobs" />
    </>
  )
}
export function RecruiterOpenJobDetail() {
  const { id } = useParams()
  const state = useAsync(() => get(`/jobs/${id}`), [id])
  useTitle(state.data?.job?.title)
  return (<><PageHeader title="Job details" /><Async state={state}>{(d) => <JobDetailView job={d.job} backTo="/recruiter/open-jobs" />}</Async></>)
}
