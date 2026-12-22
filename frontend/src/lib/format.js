export const JOB_TYPE_LABEL = {
  permanent: 'Permanent', contract: 'Contract', gig: 'Gig', apprentice: 'Apprentice',
  campus: 'Campus', consultant: 'Consultant',
}
export const WORK_MODE_LABEL = { onsite: 'On-site', remote: 'Remote', hybrid: 'Hybrid' }
export const jobTypeLabel = (v) => JOB_TYPE_LABEL[v] || titleCase(v)
export const workModeLabel = (v) => WORK_MODE_LABEL[v] || titleCase(v)

export const titleCase = (s = '') =>
  String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const APPLICATION_STATUSES = ['submitted', 'reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn']
export const EMPLOYER_SETTABLE = ['reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'rejected']
export const JOB_STATUSES = ['draft', 'open', 'paused', 'closed', 'filled']

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function formatDate(v) {
  if (!v) return '–'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '–' : dateFmt.format(d)
}
export function formatDateTime(v) {
  if (!v) return '–'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '–' : dateTimeFmt.format(d)
}
export function timeAgo(v) {
  if (!v) return ''
  const s = Math.round((Date.now() - new Date(v).getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} day${d > 1 ? 's' : ''} ago`
  const mo = Math.floor(d / 30)
  if (mo < 12) return `${mo} month${mo > 1 ? 's' : ''} ago`
  const y = Math.floor(mo / 12)
  return `${y} year${y > 1 ? 's' : ''} ago`
}
export function daysLeft(v) {
  if (!v) return null
  return Math.ceil((new Date(v).getTime() - Date.now()) / 86400000)
}

const SYMBOL = { INR: '₹', USD: '$', EUR: '€' }
export function money(n, currency) {
  if (n == null) return null
  const sym = SYMBOL[currency] ?? ''
  const v = Number(n)
  const abs = Math.abs(v)
  let short
  if (currency === 'INR' && abs >= 100000) short = `${+(v / 100000).toFixed(2)}L`
  else if (abs >= 1000000) short = `${+(v / 1000000).toFixed(2)}M`
  else if (abs >= 1000) short = `${+(v / 1000).toFixed(1)}k`
  else short = String(v)
  return `${sym}${short}${sym ? '' : ' ' + (currency || '')}`.trim()
}
export function salaryRange(job) {
  const { min_salary: lo, max_salary: hi, currency } = job
  if (lo == null && hi == null) return 'Salary not disclosed'
  if (lo != null && hi != null) return `${money(lo, currency)} – ${money(hi, currency)}`
  return lo != null ? `From ${money(lo, currency)}` : `Up to ${money(hi, currency)}`
}
export const fullName = (p) => [p?.first_name, p?.last_name].filter(Boolean).join(' ') || 'Unnamed'
export const initials = (name = '?') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
export const toInputDate = (v) => (v ? String(v).slice(0, 10) : '')
export const toInputDateTime = (v) => {
  if (!v) return ''
  const d = new Date(v)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
