# Billing API contract

The backend branch implements the snapshot and action routes. See [local setup and differences](BILLING_BACKEND.md) for activation, access checks and simulation limits. The original proposal below describes the frontend baseline.

## Original frontend proposal

## Current boundary

The existing frontend uses /api via src/lib/api.js and GET /api/auth/me for session identity. The inspected Flask routes at 83924fd do not provide these billing operations. **Every billing URL here is proposed.** No endpoint below is called by this branch. Field names are requested DTOs and logical data dependencies, subject to schema verification. No migration is implied.

## Adapter

Implement read(scope) and execute(scope, command) behind service.js using the existing authenticated client. Scope selects presentation. Flask must independently derive actor, role, organisation membership and permissions from the current session. Use JSON, same-origin cookies and existing CSRF safeguards. No passwords, payment credentials, raw device identifiers or session secrets.

- GET /api/billing/{scope} → 200 with a snapshot object containing only the sections allowed below. No request body. Use empty arrays for empty histories. Return null to the UI only for unavailable service or absent snapshot. For first-time subscriptions agree an onboarding representation before wiring this UI, which expects a current plan.
- POST /api/billing/{scope}/actions → 200 with `{ "message": "<safe feedback>", "data": <fresh snapshot> }`. Pass the command as the JSON body. Require an Idempotency-Key for writes and server-side revalidation. Never trust a quoted price, remaining seats or balance. Real money actions remain disabled pending a separate approved design.
- Failure → `{ "message": "<safe reason>", "errors": { "<field>": "<reason>" } }`. Use 401 unauthenticated, 403 forbidden, 404 inaccessible record, 409 stale state, quota or duplicate, 422 invalid input. Reject unexpected keys. Audit the outcome and return no sensitive payload.
- All records have opaque string id. All at, start, until and asOf values are ISO 8601 UTC timestamps. Monetary amounts are integer INR paise except plan form inputs, which are decimal rupee strings. Counts are nonnegative integers except signed delta. Send histories newest first. Arrays below use singular row shapes. Avoid client-side aggregation of partial pages. Before scale-out provide scoped server pagination, date/status/search and reconciled revenue totals.

## Snapshot fields and logical sources

| Scope | Data returned | Source or missing capability |
| --- | --- | --- |
| All, personal only | limit, devices[{id,name,location,at,current}], sessions[{id,device,name,at,current}], logins[{id,name,location,at,status}] | app_user, user_device, user_session, login audit including failed attempts. Need current markers and safe labels |
| Employer | asOf, subscription{plan,cycle,status,until,usage}, history[{id,at,name,cycle,status}], plans[{id,name,rank,enabled,prices,limits,features[]}] | organisation, organisation_subscription, subscription_plan. plan is the plan ID. prices keys Monthly, Quarterly, Yearly. limits and usage share keys Job postings, Team seats, Profile downloads. Include current plan even when hidden |
| Employer | licence{name,start,until,status,max,devices}, members[{id,name,email,role,seat,locked}] | licence, organisation_licence, seat_assignment, organisation_member, app_user. seat and locked are booleans |
| Candidate | wallet{balance,used,unit,offer,benefit,cost}, transactions[{id,wallet,at,name,status,delta,balance}] | wallet owned by candidate, wallet_transaction. unit is paise per credit, cost is credits. Credit or Debit must match sign |
| Candidate or employer, separate owners | payments[{id,account,at,name,amount,method,status}], invoices[{id,payment,customer,at,name,amount,tax,notice}], refunds[{id,payment,at,amount,reason,status}] | payment, invoice, refund. Require owner type, identity, tax breakdown, invoice numbering and refund lifecycle. Payment states Successful, Pending, Failed, Refunded. Refund states Pending, Approved, Rejected |
| Employer or assigned recruiter | allowance, profiles[{id,name,role,location,skills[],experience,cost}], downloads[same profile fields plus at and unique event id] | profile_view alone does not establish a download. Need authorised file delivery, event and organisation quota accounting |
| Admin or super_admin | months[] ascending UTC YYYY-MM, subscriptions[{id,name,plan,until,status}], licences[{id,name,used,max,until,status}], plans, payments, refunds, transactions | Platform reporting projection of above sources. Here plan is display name. Mask identifiers and restrict actions by staff permissions |

## POST command bodies

Each row lists allowed type strings and extra fields. IDs refer to the named resource. A representative request is `{"type":"assign","id":"<member-id>"}`.

| Role | type | Fields and checks |
| --- | --- | --- |
| Employer billing owner | subscribe, cancel | subscribe includes id (plan), cycle, amount, method. cancel has no extra fields. Check status, effective dates, price and existing usage. Define seat handling before allowing downgrade |
| Candidate | recharge, consume | recharge includes amount and method. UI accepts whole rupees 1–50000 and whole credits. consume includes id (offer). Lock wallet, validate active offer and debit once |
| Candidate or employer owner | refund | id (successful payment), reason 3–200 characters after trimming. Reject duplicate pending or completed refunds and enforce window |
| Employer owner | invite, remove, assign, revoke | invite includes email, others id (member). Normalise, deduplicate, protect owner, ensure active licence and atomically enforce max seats |
| Any signed-in user | device, others | device includes id of own non-current device. others has no fields. Protect current session. Requires separate authentication team implementation |
| Employer or assigned recruiter | download | id (profile). Validate consent, assignment, active entitlement and cost. Return short-lived download authorisation after atomic debit. Agree file response and retry policy |
| Authorised admin | approve, reject | id (pending refund). Require review rights and concurrency protection. Approval needs separate settlement confirmation |
| Authorised admin | plan | optional id for edit, name 1–40, Monthly, Quarterly, Yearly in rupees, enabled string true or false. Parse strictly, reject duplicates, validate positive prices up to 10 million with two decimals, specify rank and entitlement defaults |

Payment method labels are UPI, Card and Net banking. Confirm INR, time zones, organisation ownership, refund reversals, licence policies, tax, retention, and permitted staff roles with the team. Demo assumptions are not accounting rules.
