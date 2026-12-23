
import {
  LayoutDashboard,
  Search,
  FileText,
  UserRound,
  Building2,
  BriefcaseBusiness,
  Users,
  ClipboardList,
  ShieldCheck,
  ScrollText,
  UserCog,
  Handshake,
  Briefcase,
  Clapperboard,
  GalleryHorizontalEnd,
  MessageCircle,
  Database,
  CreditCard,
} from 'lucide-react'

export const ROLE_HOME = {
  candidate: '/candidate',
  employer: '/employer',
  recruiter: '/recruiter',
  admin: '/admin',
  super_admin: '/admin',
}

export const ROLE_LABEL = {
  candidate: 'Candidate',
  employer: 'Employer',
  recruiter: 'Recruiter',
  admin: 'Administrator',
  super_admin: 'Super administrator',
}

export const NAV = {
  candidate: [
    { to: '/candidate', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/candidate/billing', label: 'Wallet & devices', icon: CreditCard },
    { to: '/candidate/jobs', label: 'Find jobs', icon: Search },
    { to: '/candidate/applications', label: 'My applications', icon: FileText },
    { to: '/candidate/profile', label: 'My profile', icon: UserRound },
  ],

  employer: [
    { to: '/employer', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/employer/billing', label: 'Billing & access', icon: CreditCard },
    { to: '/employer/jobs', label: 'Jobs', icon: BriefcaseBusiness },
    { to: '/employer/applicants', label: 'Applicants', icon: Users },
    { to: '/employer/company', label: 'Company profile', icon: Building2 },
  ],

  recruiter: [
    { to: '/recruiter', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/recruiter/billing', label: 'Downloads & devices', icon: CreditCard },
    { to: '/recruiter/candidates', label: 'Candidates', icon: Users },
    { to: '/recruiter/jobs', label: 'Assigned jobs', icon: Briefcase },
    { to: '/recruiter/sourcing', label: 'Sourcing', icon: Handshake },
    { to: '/recruiter/open-jobs', label: 'Open jobs', icon: Search },
  ],

  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/billing', label: 'Billing & access', icon: CreditCard },
    { to: '/admin/users', label: 'Users', icon: UserCog },
    { to: '/admin/employers', label: 'Employers', icon: Building2 },
    { to: '/admin/jobs', label: 'Jobs', icon: BriefcaseBusiness },
    { to: '/admin/recruiters', label: 'Recruiters', icon: ClipboardList },
    { to: '/admin/logs', label: 'Audit & error logs', icon: ScrollText },

    // Database Explorer
    { to: '/admin/database', label: 'Database Explorer', icon: Database },
  ],
}

// Add Spotlight, Messages and role-specific cards to each dashboard.
for (const [role, links] of Object.entries(NAV)) {
  const label = {
    candidate: 'Job cards',
    recruiter: 'Candidate cards',
    employer: 'Applicant cards',
  }[role]

  links.splice(
    1,
    0,
    {
      to: ROLE_HOME[role] + '/spotlight',
      label: 'Spotlight',
      icon: Clapperboard,
    },
    {
      to: ROLE_HOME[role] + '/messages',
      label: 'Messages',
      icon: MessageCircle,
    },
    ...(label
      ? [{
          to: ROLE_HOME[role] + '/cards',
          label,
          icon: GalleryHorizontalEnd,
        }]
      : [])
  )
}

NAV.super_admin = NAV.admin

export { ShieldCheck }
