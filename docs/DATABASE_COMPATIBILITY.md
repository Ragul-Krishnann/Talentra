# Database compatibility notes

The app was built against the schema in `sql/Talentra_Final_Backup.sql` (56 tables, PostgreSQL 19 dump). That
backup was read directly (all table definitions, 90 constraints, 74 foreign keys, indexes) and restored into a
scratch database to run every query and test. **No schema changes are made by the application.**

## Tables used

| Area | Tables |
|---|---|
| Accounts | `app_user` (role, is_active, password_hash) |
| Candidates | `candidate`, `education`, `experience`, `candidate_skill`, `skill`, `candidate_activity` (recently viewed jobs) |
| Employers & jobs | `employer`, `job`, `job_skill` |
| Applications | `application` (unique `candidate_id, job_id`) |
| Recruiters | `recruiter`, `organisation`, `organisation_member`, `job_assignment`, `sourcing_request`, `sourced_candidate`, `profile_view` |
| Platform | `notification`, `audit_log`, `error_log` |

## Constraints the code respects

* `job.job_type` ∈ gig, permanent, contract, apprentice, campus, consultant
* `job.work_mode` ∈ onsite, remote, hybrid; `job.status` ∈ draft, open, paused, closed, filled
* `job.closing_at > posted_at`; `min_salary <= max_salary`
* `application.status` ∈ submitted, reviewing, shortlisted, interview, offered, hired, rejected, withdrawn
* `candidate_skill.proficiency_level` ∈ beginner, intermediate, advanced, expert
* `recruiter.organisation_id` is NOT NULL, so recruiters are only ever created against an existing organisation.

## Writes the application performs

Inserts/updates on the tables above, always inside transactions, always parameterised. It never deletes rows
except those a user explicitly removes themselves (their own education, experience, skill entries) and
job-skill rows when an employer edits a job's skills. `scripts/set_demo_passwords.py` (opt-in) updates
`app_user.password_hash` for six named accounts.

## Data quirks found

* Seeded accounts have placeholder password hashes (`demo_hash_N` / non-Werkzeug strings); sign-in against them fails cleanly with "Invalid email or password".
* Salaries are stored in INR, USD and EUR, so salary filtering is currency-aware.
* Most seeded jobs are `closed` or have a past `closing_at`; only open, unexpired jobs are listed publicly.
* All seeded users share one creation date, so "registrations over time" charts would be flat; the admin dashboard charts applications and job postings per month instead, which have real spread.

## Not available in the schema

Candidate languages and certifications, saved jobs for regular jobs, company logos and contact-form messages have no
supporting tables, so they were not invented.
