# Ragul's isolated Talentra integration

Use this guide for a local demonstration. Keep the original checkout, environment and database in service. All migrations, sign-ins and writes belong on a new copy. This branch includes Dharani's frontend through 917c96a and Nishanth's API at 1bbea6a. No separate frontend merge is needed.

## 1. Get a separate checkout

Start a fresh PowerShell window in a parent directory outside the current project. Use Git, Node 24 with npm, Python 3.11+ and PostgreSQL 19 client tools on PATH. Use the PC owner's existing authentication. Keep credentials, records and dumps private.

```powershell
$ErrorActionPreference = 'Stop'
function Assert-TalentSuccess { if ($LASTEXITCODE -ne 0) { throw "Previous command failed. Stop here." } }
$tag = [guid]::NewGuid().ToString('N').Substring(0,10)
$folder = Join-Path $PWD "Talentra-review-$tag"
git clone --branch feature/billing-backend https://github.com/Ragul-Krishnann/Talentra.git $folder
Assert-TalentSuccess
Set-Location $folder
git status --short --branch
git log -3 --oneline
git merge-base --is-ancestor 1bbea6a HEAD
Assert-TalentSuccess
git log --oneline HEAD..origin/main
```

If main has newer commits, review them separately after validating this branch. Keep uncommitted work on the original PC in its existing checkout. Check for inherited DB or service settings and use only the explicit local settings below.

## 2. Identify the source and make a private backup

Use a local database only. Check the existing configuration privately to identify the actual database, port and role. Never guess the source name. Use a role authorized to read the source, create a database and restore objects, usually the local database administrator. Use password prompts or private PostgreSQL credentials on the PC. Run the following blocks in order in the same terminal.

```powershell
$server = '127.0.0.1'
$port = Read-Host 'Local PostgreSQL port'
$owner = Read-Host 'Local database administrator role'
$sourceDb = Read-Host 'Existing Talentra database name'
if ($port -notmatch '^\d+$' -or $sourceDb -notmatch '^[a-zA-Z_][a-zA-Z_0-9]*$') { throw 'Check the local database and port' }
$conn = @('-h',$server,'-p',$port,'-U',$owner)
$inventory = "SELECT current_database(), inet_server_port(), count(*) FROM pg_tables WHERE schemaname='public'; SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1;"
psql -X @conn -d $sourceDb -v ON_ERROR_STOP=1 -c $inventory
Assert-TalentSuccess
```

Expect the 64-table schema with app_user, organisation_subscription, wallet_transaction, user_session, google_identity, billing-related base tables and Spotlight. If the schema is different or public includes unrelated data, stop to review the differences. Do not dump unrelated data or recreate missing base tables from guesses. The small standalone performance model and early demo schema are incompatible.

```powershell
$backupDir = Join-Path $env:LOCALAPPDATA "Talentra-private-$tag"
New-Item -ItemType Directory -Path $backupDir -ErrorAction Stop | Out-Null
$backup = Join-Path $backupDir 'talentra.dump'
pg_dump @conn --format=custom --schema=public --file=$backup --dbname=$sourceDb
Assert-TalentSuccess
$contents = pg_restore --list $backup
Assert-TalentSuccess
$contents | Select-Object -First 12
Get-FileHash $backup -Algorithm SHA256
```

This is a private copy of the application schema and its rows. Protect it like the original. It does not include cluster roles or other schemas. The only source operations are inventory and a logical dump. Do not run restore commands, seed scripts or application servers against the source.

## 3. Restore only to a brand-new database

The script deliberately does not reuse an existing destination. Never use restore options that clean objects or create the original database. Use the same local cluster so existing roles named in the grants are available.

```powershell
$demo = "talentra_review_$tag"
if ($demo -eq $sourceDb -or $demo -notmatch '^talentra_review_[0-9a-f]{10}$') { throw 'Unsafe destination' }
createdb @conn --maintenance-db=postgres --template=template0 $demo
Assert-TalentSuccess
pg_restore @conn --no-owner --single-transaction --exit-on-error --dbname=$demo $backup
Assert-TalentSuccess
function Confirm-TalentCopy {
    if ($demo -eq $sourceDb -or $demo -notmatch '^talentra_review_[0-9a-f]{10}$') { throw 'Unsafe destination' }
    $actual = psql -X @conn -d $demo -At -v ON_ERROR_STOP=1 -c 'SELECT current_database()'
    Assert-TalentSuccess
    if ($actual -ne $demo) { throw 'Wrong connection' }
}
Confirm-TalentCopy
psql -X @conn -d $demo -v ON_ERROR_STOP=1 -c $inventory
Assert-TalentSuccess
$counts = "SELECT (SELECT count(*) FROM app_user) AS users,(SELECT count(*) FROM candidate) AS candidates,(SELECT count(*) FROM job) AS jobs,(SELECT count(*) FROM application) AS applications;"
psql -X @conn -d $demo -v ON_ERROR_STOP=1 -c $counts
Assert-TalentSuccess
```

Record the four counts. If restore fails, stop and diagnose the missing role, extension or schema dependency. Use a fresh destination on retry. Never point the demo back at the source.

## 4. Apply only the billing migration on the copy

```powershell
Confirm-TalentCopy
psql -X @conn -d $demo -v ON_ERROR_STOP=1 --single-transaction -f backend/migrations/billing.sql
Assert-TalentSuccess
psql -X @conn -d $demo -v ON_ERROR_STOP=1 -c $inventory -c $counts
Assert-TalentSuccess
```

Expect 66 public tables and unchanged user, candidate, job and application counts. The new tables are billing_command and billing_download. The migration also adds columns, constraints, indexes and triggers. Do not rerun base installers, reset passwords, assign ownership by company name or convert legacy financial history. The original has no schema changes.

Use the existing restricted application login. The supplied schema uses talentra_app. If the role differs, review its grants and substitute the actual role in the following copy-only SQL. Check whether the app role has the original privileges on the existing tables. Do not grant superuser or payment/refund update privileges.

```powershell
Confirm-TalentCopy
psql -X @conn -d $demo -v ON_ERROR_STOP=1 -1 -c "GRANT USAGE ON SCHEMA public TO talentra_app; GRANT SELECT, INSERT ON public.billing_command, public.billing_download TO talentra_app; GRANT USAGE ON SEQUENCE public.billing_command_id_seq, public.billing_download_id_seq TO talentra_app;"
Assert-TalentSuccess
```

## 5. Start the API with a guarded target

Use a fresh environment in the clone. These settings last only in this PowerShell session. Do not copy the original .env. Do not display passwords or put passwords in command arguments. If the ports below are busy, choose unused ports and adjust both terminals.

```powershell
Set-Location backend
python -m venv venv
Assert-TalentSuccess
$python = Join-Path $PWD 'venv\Scripts\python.exe'
& $python -m pip install -r requirements.txt
Assert-TalentSuccess
Confirm-TalentCopy
$env:DB_HOST=$server
$env:DB_PORT=$port
$env:DB_NAME=$demo
$env:DB_USER=Read-Host 'Restricted app login'
$env:DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'App DB password' -AsSecureString)).Password
$env:SECRET_KEY=(& $python -c "import secrets;print(secrets.token_hex(32))")
$env:BILLING_ENABLED='true'
$env:BILLING_SIMULATION='true'
$env:FLASK_DEBUG='false'
$env:TALENTRA_TEST_DB='0'
$env:SESSION_COOKIE_SECURE='false'
$env:CORS_ORIGINS='http://localhost:5195'
& $python -c "import db,sys; r=db.fetch_one('SELECT current_database() AS target, current_user AS app_role, inet_server_port() AS port');print(r);sys.exit(0 if r['target']==sys.argv[1] and str(r['port'])==sys.argv[2] else 1)" $demo $port
Assert-TalentSuccess
Write-Output "Frontend directory: $folder\frontend"
& $python -m flask --app app run --host 127.0.0.1 --port 5014 --no-reload
```

## 6. Start the connected frontend

Open another PowerShell in the printed frontend directory of the new clone. Keep the first terminal running.

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$env:TALENTRA_API_TARGET='http://127.0.0.1:5014'
npm run dev -- --host localhost --port 5195 --strictPort
```

Use a separate browser profile to avoid mixing localhost cookies with another app. Check http://localhost:5195/api/health for a connected database and open http://localhost:5195/login. The billing-local preview is unrelated. Google sign-in is optional and requires an authorized origin and the team's public client ID. Use password sign-in for the initial test.

## 7. Verify and showcase

1. Confirm the admin Database Explorer shows the new database name and 66 tables. Stop if the target differs. Verify the existing dashboards, Cards, Spotlight and Messages.
2. In admin Finance, verify plan prices and publish a demo plan on the copy if needed. Use authorized test accounts. The repository does not supply Nishanth's accounts or login credentials.
3. Sign in as a candidate and simulate a recharge. Refresh, inspect the invoice and request a refund. Confirm the admin can review it and the decision appears on the candidate dashboard. Use another recharge to test the profile boost.
4. Use an employer without an active unmanaged subscription. Subscribe and assign a seat to a recruiter of that organisation. Use a job assigned to that recruiter with an eligible applicant. Download the text profile, refresh and check the shared allowance. See [billing rules and limitations](BILLING_BACKEND.md).
5. Test device revocation with independent profiles. All financial operations are simulations. No live provider, outbound invitations or real transfers are required.
6. Do not run pytest against the original or this presentation copy. The suite creates and deletes test records. Use a third disposable test database if automated tests are needed.

## 8. Stop or roll back

Stop the two new servers with Ctrl+C and close those terminals to clear their environment. The existing checkout and its connection settings are unchanged. Leave the private dump and review database protected for the presentation. Do not drop, rename or restore over any existing database. Report the git commit, demo database name, before/after counts, tested roles and unresolved items without credentials. Do not push, merge or deploy from Ragul's PC unless he requests it.
