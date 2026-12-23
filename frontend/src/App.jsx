
import { lazy, Suspense, useEffect } from 'react'
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'

import ProtectedRoute from './layouts/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'
import PublicLayout from './layouts/PublicLayout'

import Messages from './pages/Messages'

import Home from './pages/public/Home'
import Spotlight from './pages/public/Spotlight'
import { JobsPage, PublicJobDetail } from './pages/public/Jobs'
import { Login, NotFound, Register } from './pages/public/Auth'

import CandidateOverview from './pages/candidate/Overview'
import CandidateJobs, {
  CandidateJobDetail,
} from './pages/candidate/Jobs'
import CandidateApplications from './pages/candidate/Applications'
import CandidateProfile from './pages/candidate/Profile'

import EmployerOverview from './pages/employer/Overview'
import EmployerCompany from './pages/employer/Company'
import EmployerJobs from './pages/employer/Jobs'
import EmployerJobForm from './pages/employer/JobForm'
import EmployerApplicants from './pages/employer/Applicants'

import RecruiterOverview from './pages/recruiter/Overview'
import RecruiterCandidates, {
  RecruiterCandidateDetail,
} from './pages/recruiter/Candidates'
import RecruiterJobs from './pages/recruiter/Jobs'
import RecruiterSourcing from './pages/recruiter/Sourcing'
import RecruiterOpenJobs, {
  RecruiterOpenJobDetail,
} from './pages/recruiter/OpenJobs'

import AdminOverview from './pages/admin/Overview'
import AdminUsers from './pages/admin/Users'
import AdminEmployers from './pages/admin/Employers'
import AdminJobs from './pages/admin/Jobs'
import AdminRecruiters from './pages/admin/Recruiters'
import AdminLogs from './pages/admin/Logs'
import DatabaseExplorer from './pages/admin/DatabaseExplorer'

const Billing = lazy(() => import('./pages/billing/Billing'))

function ScrollToHash() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      setTimeout(() => {
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({ behavior: 'smooth' })
      }, 50)
    } else {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])

  return null
}

export default function App() {
  return (
    <>
      <ScrollToHash />

      <Routes>
        {/* Public pages */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/spotlight" element={<Spotlight />} />
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/jobs/:id" element={<PublicJobDetail />} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Candidate dashboard */}
        <Route element={<ProtectedRoute roles={['candidate']} />}>
          <Route path="/candidate" element={<DashboardLayout />}>
            <Route path="billing/:section?" element={<Suspense fallback="Loading…"><Billing scope="candidate" /></Suspense>} />
            <Route index element={<CandidateOverview />} />
            <Route path="spotlight" element={<Spotlight embedded />} />
            <Route path="messages/:peer?" element={<Messages />} />
            <Route path="cards" element={<CandidateJobs />} />
            <Route path="jobs" element={<CandidateJobs />} />
            <Route path="jobs/:id" element={<CandidateJobDetail />} />
            <Route path="applications" element={<CandidateApplications />} />
            <Route path="profile" element={<CandidateProfile />} />
          </Route>
        </Route>

        {/* Employer dashboard */}
        <Route element={<ProtectedRoute roles={['employer']} />}>
          <Route path="/employer" element={<DashboardLayout />}>
            <Route path="billing/:section?" element={<Suspense fallback="Loading…"><Billing scope="employer" /></Suspense>} />
            <Route index element={<EmployerOverview />} />
            <Route path="spotlight" element={<Spotlight embedded />} />
            <Route path="messages/:peer?" element={<Messages />} />
            <Route path="cards" element={<EmployerApplicants />} />
            <Route path="jobs" element={<EmployerJobs />} />
            <Route path="jobs/new" element={<EmployerJobForm />} />
            <Route path="jobs/:id/edit" element={<EmployerJobForm />} />
            <Route path="applicants" element={<EmployerApplicants />} />
            <Route path="company" element={<EmployerCompany />} />
          </Route>
        </Route>

        {/* Recruiter dashboard */}
        <Route element={<ProtectedRoute roles={['recruiter']} />}>
          <Route path="/recruiter" element={<DashboardLayout />}>
            <Route path="billing/:section?" element={<Suspense fallback="Loading…"><Billing scope="recruiter" /></Suspense>} />
            <Route index element={<RecruiterOverview />} />
            <Route path="spotlight" element={<Spotlight embedded />} />
            <Route path="messages/:peer?" element={<Messages />} />
            <Route path="cards" element={<RecruiterCandidates />} />
            <Route path="candidates" element={<RecruiterCandidates />} />
            <Route
              path="candidates/:id"
              element={<RecruiterCandidateDetail />}
            />
            <Route path="jobs" element={<RecruiterJobs />} />
            <Route path="sourcing" element={<RecruiterSourcing />} />
            <Route path="open-jobs" element={<RecruiterOpenJobs />} />
            <Route
              path="open-jobs/:id"
              element={<RecruiterOpenJobDetail />}
            />
          </Route>
        </Route>

        {/* Admin and Super Admin dashboard */}
        <Route
          element={
            <ProtectedRoute roles={['admin', 'super_admin']} />
          }
        >
          <Route path="/admin" element={<DashboardLayout />}>
            <Route path="billing/:section?" element={<Suspense fallback="Loading…"><Billing scope="admin" /></Suspense>} />
            <Route index element={<AdminOverview />} />
            <Route path="spotlight" element={<Spotlight embedded />} />
            <Route path="messages/:peer?" element={<Messages />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="employers" element={<AdminEmployers />} />
            <Route path="jobs" element={<AdminJobs />} />
            <Route path="recruiters" element={<AdminRecruiters />} />
            <Route path="logs" element={<AdminLogs />} />

            {/* Database Explorer */}
            <Route
              path="database"
              element={<DatabaseExplorer />}
            />
          </Route>
        </Route>

        <Route
          path="/super_admin/*"
          element={<Navigate to="/admin" replace />}
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}
