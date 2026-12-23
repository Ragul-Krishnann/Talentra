# Ragul’s integration checklist

For the connected branch, follow [the backend setup](BILLING_BACKEND.md) first. The instructions below describe the earlier frontend-only branch.

## Bring in the branch

1. Use a clean checkout. Run `git status --short --branch` and preserve local changes. Use a separate clone if necessary. Run `git fetch origin main`. The original base is 83924fd.
2. After publication fetch with `git fetch origin feature/subscriptions-wallet-ui`, then `git switch --track origin/feature/subscriptions-wallet-ui` in a fresh clone. Before publication use the private bundle instructions below instead.
3. Inspect `git log --format="%h %an %ae %s" origin/main..HEAD` and `git diff --stat origin/main...HEAD`. Preserve the authored commits with a merge commit. Do not squash, force push or copy files as a new author. Resolve concurrent App.jsx and nav.js edits by keeping the existing protected parents, Database Explorer and all other team routes.
4. In frontend use Node 24 and npm ci. Run npm run build and npm run lint. Target changes with `npx eslint src/pages/billing src/App.jsx src/lib/nav.js`. At review the build passed with a large bundle warning. Full lint reports existing unused ArrowLeft and tableMap and an effect state update in DatabaseExplorer.jsx. These were left unchanged.

## Private Windows preview without PostgreSQL

Extract the handoff archive outside your existing repository. The included Windows launcher performs these steps in a fresh folder. You can also run them manually in PowerShell from the extracted directory.

```powershell
git clone --branch main https://github.com/Ragul-Krishnann/Talentra.git Talentra-review
cd Talentra-review
git bundle verify ../billing.bundle
git fetch ../billing.bundle refs/heads/feature/subscriptions-wallet-ui
git switch -c feature/subscriptions-wallet-ui FETCH_HEAD
git check-ignore frontend/billing-local/fixtures.js
Copy-Item -Recurse ../billing-local frontend/billing-local
cd frontend
npm ci
npm run dev -- --open /billing-local/
```

The bundle needs the original main history. Stop on any failure or branch collision. The preview folder is supplied privately outside Git. Copy it only into a checkout containing the ignore rule. Never place it in public, import it from src, or deploy a development server. The separate HTML entry mounts only in Vite development mode and uses a hash router and in-memory service. It never authenticates, sets a role in the real app or contacts Flask. Open http://localhost:5173/billing-local/ using the port Vite prints. Follow BILLING_FRONTEND.md for the demo. Stop with Ctrl+C. Restart from frontend with the last command.

## Production handoff

- Build from a fresh checkout without billing-local. Serve only dist. Confirm no preview entry, fixture labels, sample accounts or development ledgers. The regular app at / uses the real guards. Signed-out billing URLs must redirect to login. Until the API is implemented, authenticated billing pages show a disconnected message.
- Coordinate with Nishanth on BILLING_API_CONTRACT.md. Map approved responses through service.js, restrict available actions by capability and implement server-side checks. Do not connect simulated checkout, refunds or session actions to live services. Review new-production access and data retention before rollout.
- With the existing test backend, sign in as each role. Verify own sections and deny cross-role URLs and foreign IDs. Check login, Google sign-in, dashboards, job and applicant flows, cards, Spotlight, requests, messages and /admin/database. Confirm independent personal and organisation balances after refresh. Test duplicate submissions, final-seat contention, stale prices, failed refunds, expired session, print and keyboard access. These live checks require the team backend.
- Only after Dharani approves publishing, verify the publishing account with gh auth status and gh api user. Publish the feature branch and open a PR to main under her account. Retain authorship when merging.
