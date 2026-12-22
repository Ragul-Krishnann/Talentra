import { Mail, MapPin, Phone } from 'lucide-react'
import { Badge } from './ui'
import { formatDate, titleCase } from '../lib/format'

const range = (a, b) => `${a ? formatDate(a) : '?'} – ${b ? formatDate(b) : 'Present'}`

export function Section({ title, children, empty }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children || <p className="text-sm text-muted">{empty}</p>}
    </section>
  )
}

/** Read-only candidate profile body: contact, summary, skills, education, experience. */
export default function CandidateView({ c }) {
  return (
    <div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
        {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-2 hover:text-brand-600"><Mail size={15} />{c.email}</a>}
        {c.phone && <span className="inline-flex items-center gap-2"><Phone size={15} />{c.phone}</span>}
        {c.location && <span className="inline-flex items-center gap-2"><MapPin size={15} />{c.location}</span>}
      </div>
      {c.summary && <p className="mt-4 text-sm leading-7 text-slate-600">{c.summary}</p>}
      <Section title="Skills" empty="No skills listed.">
        {c.skills?.length > 0 && <div className="flex flex-wrap gap-2">{c.skills.map((s) => (
          <Badge key={s.id} tone="blue">{s.name}{s.proficiency_level ? ` • ${titleCase(s.proficiency_level)}` : ''}{s.years_of_experience != null ? ` • ${s.years_of_experience}y` : ''}</Badge>))}</div>}
      </Section>
      <Section title="Experience" empty="No experience listed.">
        {c.experience?.length > 0 && <ul className="space-y-4">{c.experience.map((e) => (
          <li key={e.id}><p className="text-sm font-medium">{e.job_title} <span className="font-normal text-muted">at {e.company_name}</span></p>
            <p className="text-xs text-muted">{range(e.start_date, e.end_date)}{e.employment_type ? ` • ${titleCase(e.employment_type)}` : ''}</p>
            {e.description && <p className="mt-1 text-sm text-slate-600">{e.description}</p>}</li>))}</ul>}
      </Section>
      <Section title="Education" empty="No education listed.">
        {c.education?.length > 0 && <ul className="space-y-4">{c.education.map((e) => (
          <li key={e.id}><p className="text-sm font-medium">{e.institution_name}</p>
            <p className="text-xs text-muted">{[e.degree, e.field_of_study].filter(Boolean).join(', ')}{e.degree || e.field_of_study ? ' • ' : ''}{range(e.start_date, e.end_date)}{e.grade ? ` • Grade ${e.grade}` : ''}</p></li>))}</ul>}
      </Section>
    </div>
  )
}
