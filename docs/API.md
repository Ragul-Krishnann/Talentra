# Talentra API

Base URL (dev): `http://127.0.0.1:5000` (the frontend reaches it through the Vite proxy at `/api`).
All bodies are JSON. Successful responses contain `"success": true`; errors return
`{"success": false, "message": "...", "errors": {"field": "..."}}`.

Status codes: `200` OK, `201` created, `400` bad request, `401` not signed in, `403` wrong role / forbidden,
`404` not found (also used to hide other users' records), `409` conflict (duplicate, invalid state), `415` not JSON,
`422` validation failed, `429` too many sign-in attempts, `500` unexpected (generic message; logged).

Pagination query params: `page`, `per_page`. List responses include `pagination: {page, per_page, total, pages}`.

## Health & auth

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | DB connectivity |
| POST | `/api/auth/register` | `{email, password, role: candidate\|employer, profile:{...}}`; candidate profile: `first_name*, last_name, phone, location`; employer: `company_name*, industry, website, location`. Signs the user in. |
| POST | `/api/auth/login` | `{email, password}` → `user {id,email,role,name,home}` |
| GET | `/api/auth/me` | `authenticated` flag + user |
| POST | `/api/auth/logout` | |

## Public

| Method | Path | Notes |
|---|---|---|
| GET | `/api/jobs` | `q, location, job_type (csv), work_mode (csv), skills (csv ids, any), currency, salary_min, salary_max, sort=recent\|salary_desc\|closing_soon` |
| GET | `/api/jobs/meta` | filter options (types, modes, locations, currencies, salary range per currency, skills) |
| GET | `/api/jobs/<id>` | live jobs (or one the signed-in candidate applied to); includes `application` for candidates |
| GET | `/api/public/stats` | homepage counts + latest jobs |
| GET | `/api/skills` | skill catalogue |

## Candidate (role `candidate`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/candidate/dashboard` | stats, status breakdown, recent applications, recently viewed, recommended jobs, profile completeness |
| GET / PUT | `/api/candidate/profile` | |
| POST / PUT / DELETE | `/api/candidate/education[/<id>]` | |
| POST / PUT / DELETE | `/api/candidate/experience[/<id>]` | |
| POST | `/api/candidate/skills` | `{skill_id, proficiency_level, years_of_experience}`; upserts |
| DELETE | `/api/candidate/skills/<candidate_skill_id>` | |
| GET | `/api/candidate/applications` | `status` filter |
| POST | `/api/candidate/applications` | `{job_id, cover_letter?}`; 409 if already applied |
| DELETE / PATCH | `/api/candidate/applications/<id>` | withdraw (`PATCH {"status":"withdrawn"}`) |

## Employer (role `employer`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/employer/dashboard` | |
| GET / PUT | `/api/employer/profile` | verification status is read-only |
| GET / POST | `/api/employer/jobs` | `POST` with `publish: true` publishes, otherwise saves a draft |
| GET / PUT | `/api/employer/jobs/<id>` | |
| POST | `/api/employer/jobs/<id>/<action>` | `publish`, `pause`, `close`, `fill` |
| GET | `/api/employer/applications` | `job_id, status, q` |
| GET / PATCH | `/api/employer/applications/<id>` | `PATCH {status}` |

## Recruiter (role `recruiter`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/recruiter/dashboard` | |
| GET | `/api/recruiter/candidates` | `q, location, skills (csv ids, must have all)` |
| GET | `/api/recruiter/candidates/<id>` | records a `profile_view` |
| GET | `/api/recruiter/jobs` | jobs assigned within the organisation |
| GET / PATCH | `/api/recruiter/applications[/<id>]` | assigned jobs only |
| GET / POST | `/api/recruiter/sourcing-requests` | |
| PATCH | `/api/recruiter/sourcing-requests/<id>` | `{status}` open, in_progress, completed, cancelled |
| GET / POST | `/api/recruiter/sourcing-requests/<id>/candidates` | |
| PATCH | `/api/recruiter/sourced-candidates/<id>` | submitted, reviewing, shortlisted, rejected, hired |

## Admin (roles `admin`, `super_admin`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/dashboard` | |
| GET | `/api/admin/users` | `q, role, active` |
| PATCH | `/api/admin/users/<id>` | only `{is_active}`; cannot target yourself; only a super admin may change admins |
| GET | `/api/admin/employers`, PATCH `/api/admin/employers/<id>` | `{verification_status}` |
| GET | `/api/admin/jobs`, PATCH `/api/admin/jobs/<id>` | `{status}` |
| POST | `/api/admin/jobs/<id>/assign` | `{recruiter_id}` |
| GET | `/api/admin/organisations`, `/api/admin/recruiters` | |
| POST | `/api/admin/recruiters` | creates user + recruiter + organisation_member |
| GET | `/api/admin/audit-logs`, `/api/admin/error-logs` | |

## Notifications (any signed-in user)

`GET /api/notifications`, `POST /api/notifications/read`, `POST /api/notifications/<id>/read`.
