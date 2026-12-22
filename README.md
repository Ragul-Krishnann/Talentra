# Talentra_

Talentra is a recruitment platform that connects **candidates**, **employers**, **recruiters** and
**administrators**. Flask + PostgreSQL backend, React (Vite) + Tailwind frontend.

* Public site: home page, live job search with filters, job details, registration and sign-in
* Candidate dashboard: overview, job search, apply, application tracking and withdrawal, full profile
* Employer dashboard: overview, company profile, job lifecycle (draft / publish / pause / fill / close), applicant review and status updates
* Recruiter dashboard: talent search, assigned jobs and applications, sourcing requests
* Admin dashboard: platform statistics, users, employer verification, job oversight, recruiter creation, audit and error logs

Everything is read from and written to your **existing** 56-table PostgreSQL database. No schema
changes are made and no tables are created, dropped or truncated.

---

## Project layout

```
Talentra/
├── backend/
│   ├── app.py              Flask app factory, error handling, security headers
│   ├── config.py           Settings read from backend/.env
│   ├── db.py               Connection pool + parameterised query helpers + transactions
│   ├── routes/             Blueprints: auth, public, candidate, employer, recruiter, admin, notifications
│   ├── services/           Business logic and SQL (one module per area)
│   ├── utils/              auth (roles, audit log), validation, errors
│   ├── scripts/            set_demo_passwords.py (optional, opt-in)
│   ├── tests/              37 integration tests (pytest)
│   ├── requirements.txt
│   └── .env.example
├── frontend/               React + Vite + Tailwind CSS 4 + React Router + Recharts + Lucide
├── data_generator/         (unchanged) scripts that produced the seed data
├── docs/                   database_documentation.md, ER diagram, API.md, DATABASE_COMPATIBILITY.md
└── sql/                    Talentra_Final_Backup.sql (unchanged)
```

---

## Windows setup

Prerequisites: Python 3.11+, Node.js 20+, PostgreSQL with your Talentra database restored.

### 1. Backend

```powershell
cd Talentra\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env      # skip if you already have a .env; NEVER overwrite your existing one
```

Edit `backend\.env` (it is git-ignored):

```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=postgres            # the database that holds your Talentra tables
DB_USER=postgres
DB_PASSWORD=<your password>
SECRET_KEY=<long random string>
```

Generate a secret with: `python -c "import secrets; print(secrets.token_hex(32))"`.
If `SECRET_KEY` is empty the server still starts but logs a warning and sessions reset on every restart.

Start the API:

```powershell
python app.py               # http://127.0.0.1:5000
```

Check it: open http://127.0.0.1:5000/api/health, which should report `"database": "connected"`.

### 2. Frontend

```powershell
cd Talentra\frontend
npm install
npm run dev                 # http://localhost:5173
```

Open **http://localhost:5173**. Always use `localhost` in the browser. Vite proxies `/api` to Flask, so the
session cookie is same-origin and there is no `localhost` vs `127.0.0.1` cookie problem and no CORS to configure.

Production build: `npm run build` (output in `frontend\dist`).

### 3. Signing in

The ~10,500 accounts already in your database were generated with **placeholder password hashes**
(for example `demo_hash_13`), so nobody can sign in to them. You have two options:

* **Register new accounts** at `/register` (candidate or employer). Passwords are hashed with Werkzeug (scrypt).
* **Optionally** give the six seeded demo accounts a real password. This runs a single `UPDATE` on those rows only
  and refuses to run without `--yes`:

  ```powershell
  cd Talentra\backend
  python scripts\set_demo_passwords.py --list                       # shows what would change
  python scripts\set_demo_passwords.py --yes                        # prompts for a password
  ```

  Accounts: `arun@gmail.com` (candidate), `hr@techcorp.com` (employer), `recruiter1@talentra.com` and
  `recruiter2@talentra.com` (recruiters), `admin@talentra.com` (admin), `superadmin@talentra.com` (super admin).

Public registration only creates **candidate** and **employer** accounts. Recruiters belong to an existing
organisation, so an administrator creates them (Admin → Recruiters). Admin accounts can't be self-registered.

---

## Testing

Backend (37 integration tests against a real PostgreSQL database):

The tests create and then delete their own rows (emails ending `@pytest.talentra.test`). To keep your real data
completely out of the picture they **refuse to run** unless `TALENTRA_TEST_DB=1` is set and `DB_NAME` contains
the word `test`. Create a scratch copy and point the tests at it:

```powershell
createdb -U postgres talentra_test
pg_restore -U postgres -d talentra_test ..\sql\Talentra_Final_Backup.sql
cd Talentra\backend
$env:DB_NAME = "talentra_test"; $env:TALENTRA_TEST_DB = "1"
python -m pytest tests -q
```

Frontend: `npm run lint` and `npm run build`.

---

## Security notes

* Passwords hashed with Werkzeug (scrypt); failed sign-ins are throttled per IP+email; sign-in errors don't reveal which half was wrong.
* Role comes only from the server-side session (Flask-Login) and is re-read from the database on every request, so deactivating a user takes effect immediately. A role sent by the client is never trusted.
* Every query is parameterised; `LIKE` wildcards in search input are escaped; sort/filter column names come from fixed whitelists.
* Ownership is enforced in SQL: employers only reach their own jobs and applications, candidates only their own records, recruiters only their organisation's assigned jobs and sourcing requests.
* Session cookie is HttpOnly + SameSite=Lax; mutating requests must be `application/json` (cheap CSRF defence); CORS is limited to the configured origins. Set `SESSION_COOKIE_SECURE=true` behind HTTPS.
* Unexpected errors return a generic message and are recorded in the existing `error_log` table; important actions are recorded in `audit_log`.
* No secrets in frontend code. `.env` is git-ignored and excluded from the release ZIP.

---

## Business rules worth knowing

* **Job types** are the database's own values: permanent, contract, gig, apprentice, campus, consultant. (The earlier code used `full_time`, which the database rejects.)
* **Public listings** show jobs with status `open` whose closing date hasn't passed. Many seeded jobs have expired, so the live count is far below the 2,000 stored.
* **Applications**: one per candidate and job (database unique constraint, also checked in code). Candidates can withdraw while the status is submitted, reviewing, shortlisted, interview or offered; a withdrawn application cannot be re-submitted. Employers and recruiters can set reviewing, shortlisted, interview, offered, hired or rejected, and cannot change a withdrawn application.
* **"Pending"** on the candidate dashboard means `submitted` plus `reviewing`.
* **Employer verification**: new employers start as `pending` and can still publish; an admin can verify or reject. Rejected employers cannot publish.
* **Recruiter scope**: a recruiter sees jobs assigned (via `job_assignment`) to any recruiter in the same organisation, and sourcing requests of that organisation. Admins assign recruiters to jobs.
* Candidates receive an in-app notification when an employer or recruiter changes an application's status.

See `docs/API.md` for every endpoint and `docs/DATABASE_COMPATIBILITY.md` for how the app maps onto the schema.

---

## Known limitations

* The schema has no per-candidate languages or certifications (`language` is a UI-language list, `licence` is organisation seat licensing), so the profile does not include those sections.
* There is no saved-jobs / favourites table for regular jobs (`gig_favourite` is for gigs), so cards have no heart button.
* The contact section shows an email address (`support@talentra.com`, a placeholder) instead of a form because no table stores contact messages. Replace it with your real address in `frontend/src/pages/public/Home.jsx`.
* Company logos aren't stored, so companies are shown as lettered tiles.
* Roles `consultant`, `account_admin` and `placement_officer` exist in the database but have no dashboard in this release.
