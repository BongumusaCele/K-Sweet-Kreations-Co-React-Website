# Railway deployment (free plan)

Live site: <https://bakery-web-production-7d9b59b8.up.railway.app>

Project: <https://railway.com/project/2388e55a-6c5b-4968-9cb4-e6da83b11c69>

The owner approved switching the Railway database to PostgreSQL to fit Free-tier resource limits. The local SQL Server setup and Azure resources are unchanged. PostgreSQL starts with the same application structure, no copied records and one securely bootstrapped Admin. Normal public registration remains Customer-only.

## Services and limits

- `bakery-web`: React and ASP.NET Core served from one HTTPS origin; `/api` is same-origin.
- `Postgres`: fresh PostgreSQL database with its own migration history. It uses the Free plan's single persistent volume.
- `bakery-media`: private S3-compatible bucket for uploaded photos and private custom-cake images. Public product photos are served by the API; private images retain the API's authorization checks.
- Data Protection keys are stored in `DataProtectionKeys` in PostgreSQL, keeping payment-return cookies usable across container redeployments without a second volume.

Both compute services are capped at 0.5 GB RAM and 1 CPU. The app container runs as the unprivileged `app` user. No paid subscription was enabled. The account initially has $5 in trial credits; Free-plan eligibility, monthly credits and current limits are controlled by Railway. Free services may sleep and stop when credits are exhausted. This is **not an unlimited, always-on availability guarantee** for a commercial store. Background email/payment checks can keep a service awake and consume credits. Watch usage and never enable a paid plan without the owner's approval.

Railway rejected a custom $5 usage cap because its custom cap minimum is $10. No $10 cap or paid plan was enabled as a substitute. The account remains on its free/trial allowance. See [Free plan](https://docs.railway.com/pricing/free-plan) and [current pricing](https://railway.com/pricing).

## Releases from GitHub main

Deployments follow `feature/*` → pull request → `develop` → release pull request → `main`. Both repositories run checks before release. Main pull requests must come from the same repository's `develop` branch.

The frontend repository coordinates the combined application. First merge the verified backend release into its GitHub `main`. Then set `deploy/railway/release.json` to that full backend commit SHA and merge the frontend release through `develop` into `main`. A backend merge alone does not deploy. This pin prevents an unrelated backend change from being included accidentally.

`.github/workflows/railway-release.yml` runs on frontend `main`. It checks formatting, lint, frontend unit tests, browser tests and backend tests, verifies both source commits are on GitHub main, and packages exact committed sources using `git archive`. The deployment job consumes that artifact, uploads it with a project-scoped Railway token, and verifies `/api/health` and `/release.json` match the expected revisions. Concurrent releases are queued. No local working-tree upload is part of this workflow.

The GitHub environment `railway-sandbox` allows only `main`. Its `RAILWAY_TOKEN` secret belongs to this Railway project and production environment. Create a project token in Railway project Settings → Tokens, then run the hidden local prompt:

```powershell
./tools/Configure-GitHubDeploy.ps1
```

Never paste the token into chat, commit it, or use frontend `VITE_*` variables. Missing credentials cause deployment to fail; checks can still run. Do not substitute a broader account token.

For local inspection only, check out clean `main` branches in both repositories, with backend HEAD matching the release pin, and run:

```powershell
./tools/Prepare-Railway.ps1 -ValidateOnly
./tools/Prepare-Railway.ps1
```

The packager rejects dirty checkouts, feature branches, unmerged commits and a mismatched backend revision. It creates a new ignored `.railway-deploy/` folder from allowlisted tracked files and excludes secrets, machine settings, customer uploads and build outputs. Deploy through GitHub Actions, using a main push or rerunning its release workflow.

For rollback, restore the previous reviewed source and backend pin through the same pull-request path, then let checks and deployment run again. Database changes need a separately reviewed migration and recovery plan: the runtime database role cannot apply schema changes, and health reports migration-required when PostgreSQL has pending migrations. Do not enable automatic privileged migrations for routine releases.

## Backend settings

Secrets belong in Railway's private service variables, never frontend `VITE_*` variables or source code. The owner explicitly approved transferring the local Brevo settings to Railway.

| Variable                                                   | Purpose                                                                                                     |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `Database__Provider=PostgreSQL`                            | Selects the separate PostgreSQL context and migrations. Missing/other values preserve SQL Server locally.   |
| `ConnectionStrings__DefaultConnection`                     | PostgreSQL connection using the restricted `ksk_app` role and private database hostname.                    |
| `Jwt__Key`                                                 | New random production signing secret.                                                                       |
| `Hosting__BehindProxy=true`                                | Trusts one platform ingress hop for forwarded IP/protocol, not Host. Enable only behind the platform proxy. |
| `Hosting__PersistKeysToDatabase=true`                      | Stores recovery-cookie keys in PostgreSQL.                                                                  |
| `Storage__S3Endpoint`                                      | `${{bakery-media.ENDPOINT}}`                                                                                |
| `Storage__S3Bucket`                                        | `${{bakery-media.BUCKET}}`                                                                                  |
| `Storage__S3Region`                                        | `${{bakery-media.REGION}}`                                                                                  |
| `Storage__S3AccessKey`                                     | `${{bakery-media.ACCESS_KEY_ID}}`                                                                           |
| `Storage__S3SecretKey`                                     | `${{bakery-media.SECRET_ACCESS_KEY}}`                                                                       |
| `Brevo__Enabled`                                           | Enable only after verifying the production server's Brevo access.                                           |
| `Brevo__ApiKey`, `Brevo__SenderEmail`, `Brevo__SenderName` | Privately transferred, verified local email settings.                                                       |
| `Brevo__BusinessEmail`                                     | `prospa.bongumusa@gmail.com`                                                                                |
| `Brevo__WebsiteUrl`                                        | Final HTTPS site URL.                                                                                       |
| `Stitch__Enabled`                                          | Enabled for the explicitly approved hosted sandbox; live credentials remain blocked.                        |

The Docker image uses Production, Railway's `PORT` (default 8080), one replica, and `/api/health`. It has a 256 MB GC heap cap within the 512 MB service limit. ASP.NET Core forwards the scheme before cookies, rate limits and redirects. Do not copy Azure's `Website__RedirectOrigin` or Blob storage variables, or the app would retain Azure dependencies.

Bucket storage uses the official AWS SDK, virtual-hosted URLs by default, the bucket's actual region and private credentials. Local filesystem and existing Azure Blob support remain available for their existing environments. S3 credentials never reach customers.

## First Admin and database initialization

`tools/Configure-Railway.ps1` creates fresh database/application signing secrets and stores the initial Admin login in the ignored, Windows access-restricted `.deployment-private/railway-admin.local.json`. It refuses to overwrite an existing bootstrap credential file. It does not send emails or payments.

For the initial deployment, temporary variables enable the explicit initializer:

- `Deployment__InitializeOnStart=true`
- `ConnectionStrings__MigrationConnection`: PostgreSQL owner's connection
- `Deployment__ApplicationPassword`: generated runtime-role password
- `SeedAdmin__Enabled=true`, `SeedAdmin__Email`, `SeedAdmin__Password`

The entrypoint runs `--initialize-database` before HTTP starts. Only this explicit command selects migration credentials. It applies PostgreSQL's initial schema, creates the first Admin and provisions `ksk_app` with table/sequence read-write permissions. HTTP then uses the restricted runtime connection.

After initialization, set both flags false and remove the migration connection, application bootstrap password, Admin email and Admin password from app variables. The deployed app does not retain the database owner password. Admin seeding does not reset an existing Admin password or promote a Customer with the same email. Repeating the bootstrap-config script is intentionally blocked once local credentials exist.

There is no public Admin sign-up endpoint. Sign in with the initial Admin to add real products, photographs, collection availability and staff accounts. The store remains empty until real content is added.

The owner subsequently requested four sample catalogue products for sandbox checkout. `data/sample-products.json` contains the examples, and `tools/Add-RailwaySampleProducts.ps1` adds missing examples through the Admin API only when `testMode=true`. It preserves existing products and creates no customers, orders or payments. These samples must be reviewed or removed before commercial launch.

SQL Server keeps its existing migration history, with an additive key-storage migration. PostgreSQL has a separate initial migration/snapshot and uses `xmin` concurrency protection instead of SQL Server rowversion. Provider-specific filtered indexes retain the existing uniqueness protections. Existing local/Azure data is not migrated or deleted.

## Verification

The operator-only process command below checks database access/counts, database-backed key protection, bucket upload/read/delete, and Brevo sender API connectivity. It creates no product/order/payment records and sends no email:

```powershell
npx --yes @railway/cli ssh --service bakery-web -- dotnet /app/K-Sweet-Kreations-Co-Backend-API.dll --verify-railway
```

The bootstrap Admin login and secure HttpOnly cookies are checked separately. Normal public pages, logo/favicon, policy routes and the empty catalogue should also be checked against the real HTTPS URL. Test guest/customer workflows with disposable data only when authorized; email-enabled requests can send real messages.

Brevo may reject the Railway server's outbound IP even though local sending worked. Approve only the recognized deployment connection through Brevo's Authorized IPs when prompted. Do not disable IP protection as a shortcut. After server verification succeeds, enable Brevo and restart/redeploy. Provider API acceptance is not proof of inbox delivery.

The owner approved the Railway connection in Brevo. The deployed Admin-only `POST /api/admin/deployment/verify-email` returned `ready: true` and provider HTTP 200, and Brevo is enabled. This endpoint performs only a sender-list GET, never sends mail, and returns only status, sender readiness and an optional blocked IP. It allows approval to be rechecked on the running server without an SSH session or restart. Railway egress can change on later deployments, so another approval may be needed.

Deployment verification confirmed one Admin and zero products, orders, requests and payments. Persistent recovery-key protection and private bucket upload/read/delete succeeded. The temporary bootstrap variables were removed; routine startup diagnostics are disabled. HTTPS login produced Secure, HttpOnly cookies. No verification email or real payment was sent. The temporary SSH public key used while attempting operator verification was removed from the Railway account.

Backups and recovery need explicit setup within the plan's capabilities. Test restoration before relying on the store for customer orders. Free resources and API workers are not a substitute for reliable production hosting as the business grows.

## Payments and launch status

**The public website is currently a test store.** The owner approved hosted Stitch sandbox payments using test credentials, a registered Railway return URL and signed webhook. The test-store banner and email labels state that no real money is collected. See [hosted sandbox configuration](stitch-test-payments.md). Hosting remains Production; live client credentials are rejected.

Before a commercial launch, separate test records, obtain live Stitch Express approval/credentials, and complete/verify the explicit live-mode implementation. Do not simply remove the test banner or change the hosting environment to Development.

The existing collection-only workflow, quotes, policy pages and admin management are included. No automatic refunds or delivery workflow were added. Keep Azure intact until the Railway replacement has been reviewed; switching custom domains or retiring Azure is a separate, explicit cutover.
