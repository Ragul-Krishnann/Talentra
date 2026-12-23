# Billing frontend

For the PostgreSQL implementation, start with [the connected demo guide](BILLING_BACKEND.md). The notes below cover the original independent frontend delivery.

## Original preview

All pages live under `frontend/src/pages/billing/`. The regular app uses the existing ProtectedRoute, DashboardLayout and menu. Its adapter deliberately returns null until authorised Flask data is available. No mock ledger, payment gateway, credential prompt, database connection or session mutation ships with the branch.

## Navigation

Each prefix below accepts one optional suffix after a slash. The first listed section opens by default. Unknown sections return to the same role's default. Super administrators use the existing admin route.

| Prefix | Sections in order |
| --- | --- |
| /employer/billing | subscription, payments, licences, downloads, devices |
| /candidate/billing | wallet, payments, devices |
| /recruiter/billing | downloads, devices |
| /admin/billing | finance, devices |

## Components and behaviour

- Billing.jsx lazy loads from App.jsx, restricts sections by route scope and owns loading, retry, empty, disconnected and feedback states. Its confirmation form offers simulated UPI, card or net banking selection without instrument details.
- Shared.jsx supplies Status, Meter, Panel, Records, Dialog and Facts. Records searches displayed datasets locally, with inclusive local calendar dates, exact status and reset. Tables scroll within the card on small screens. Native dialogs trap focus and support Escape. billing.css scopes inputs, meters and print rules.
- Subscription.jsx compares cycle totals, quotas and features, tracks usage, shows the term end and a seven-day reminder, and offers renewal, cycle changes, upgrades, downgrades, cancellation and reactivation with history. The preview models Active, Expired, Suspended and Cancelled. Its plan changes reset quotas and a downgrade can release seats after a warning. Confirm real renewal, proration, capacity and suspension policy first.
- Wallet.jsx shows candidate balance value, available and used credits, custom recharge, benefit confirmation, insufficient funds, searchable signed transactions and closing balances. Demo value is illustrative.
- Payments.jsx separates personal and organisation payments. It shows pending, successful, failed and refunded records, method details, printable invoice previews, full refund requests and tracking. No money moves. Demo invoices have no tax validity.
- Licences.jsx shows validity, device allowance, assigned, maximum and free seats. Invite, remove, assign and revoke update the preview roster. Owner controls are locked and assignment stops at capacity.
- Devices.jsx covers current device, limits, last activity, active sessions, login attempts and confirmations to revoke or end other sessions. Only in-memory lists change.
- Downloads.jsx shows profile previews, cost, confirmation, insufficient allowance and searchable history. The preview emits a synthetic text file. Organisation allowance is a proposed independent entitlement. Never debit a candidate wallet here.
- Finance.jsx shows active subscriptions and pending refunds across the dataset, plus successful payments by UTC month for 3, 6 or 12 months. Refunded payments are excluded. Change the chart between INR and count or expand the values. Monitor payments, licences, subscriptions and wallet entries, review refunds, create plans and edit names, pricing and visibility. New demo plans inherit starter entitlements. Backend rules and entitlement editing remain open.
- service.js defines the disconnected service, billing cycles, INR and timestamp formatting. The separate preview supplies its own service instance. See BILLING_API_CONTRACT.md and BILLING_INTEGRATION.md.

## Short demonstration

1. Open the local preview. Employer → Yearly → Upgrade → choose a demo method → Confirm payment. Open Payments and preview the invoice. Reset the demo.
2. Under Licences assign the last seat, then revoke it. Download a sample profile and select Low credits to show the refusal.
3. As Candidate select Populated. Recharge a custom amount, use credits and filter the ledger. Request a refund under Payments.
4. Switch to Admin without resetting. Review the refund and change the revenue period. Show the plan editor. Use Devices to demonstrate revocation.
5. Try Failed payment, Pending payment, Expired, Suspended, Cancelled, Loading, Error and Empty. Error retries successfully. Changing scenario, reloading or resetting discards local changes.
