# K Sweet Kreations Co website

React 19 / Vite storefront with guest ordering, optional Customer accounts and authenticated Staff and Admin workflows backed by the sibling ASP.NET Core API. Products, accounts, requests, quotations, orders, payments, enquiries, feedback and blocked collection dates are persisted by the API. There is no preview role switch, simulated sign-in or local-storage database.

Railway deployment: [open the test store](https://bakery-web-production-7d9b59b8.up.railway.app). It uses a fresh PostgreSQL database and private object storage, while local SQL Server remains supported. Hosted Stitch sandbox checkout is explicitly enabled and labelled; no real money is collected. See [deployment setup and launch limits](docs/railway-deployment.md). Live credentials remain blocked until separate production-mode work is completed.

## Local development

1. Follow the backend repository's README to configure secrets and apply its SQL Server migrations. Start the API on `http://localhost:5088` using the `http` launch profile.
2. In this repository, run `npm ci`, then `npm run dev` with Node.js 24.
3. Open the Vite URL. The development server proxies `/api` and `/uploads` to the backend. Copy `.env.example` to `.env.local` to change the target.

Register a Customer account through the website. Sign in with the configured Admin account to open the bakery workspace and create Staff accounts or products. An empty database displays an empty catalogue until Admin adds products. Staff can review requests, issue manual quotations, approve collection times, progress orders and handle enquiries. Admin manages products, blocked dates, feedback publication and Staff accounts. Online payments are confirmed by the gateway.

## Workflows and failures

Checkout uses Stitch Express, currently in **sandbox mode** locally and on the explicitly marked Railway test store. The order is saved before the customer continues to hosted payment in the same tab, then returns to a verified receipt or a recoverable unpaid order. Background reconciliation also verifies completed attempts if the browser never returns. EFT/proof uploads and manual verification controls are no longer offered. Live charges remain disabled. See [Stitch test setup](docs/stitch-test-payments.md).

- Cake Inspiration (`#inspiration`) is separate from the shop and product-photo gallery. Visitors can view published finished custom cakes, their original prices, photographs and design details, then request a similar cake with editable size, flavour and design notes. Each new request retains the inspiration reference and receives a fresh quotation.
- Admin manages Cake Inspiration in the bakery workspace. Only collected, fully paid custom orders are eligible; the API sets the historical price from the source order. Admin uploads up to five finished-cake photographs (JPG/PNG/WebP, 2 MB each), writes the public description, confirms publication permission, and publishes or hides the entry. Private customer details and order notes are not copied into the gallery. Apply the backend's `CakeInspiration` migration before running this version.

- Ordering is guest-first: browsing, checkout, custom-cake quotes, online payments and tracking need no account. Guests receive a private code and order link (`#track/CODE`). Protected HTTP-only recovery cookies also let the same browser reopen recent orders after interrupted payment. Guests can later link an order to an account with its code.
- Standard checkout sends product IDs and quantities. The API calculates prices and validates availability and collection details. A verified full payment plus collection approval automatically confirms the order. A receipt distinguishes payment received from collection still awaiting bakery approval.
- Custom requests use manual quotations valid for three days. Acceptance creates one order. Verified 50% deposit and approved collection confirm a booking; the balance is due one day before collection. Handover requires full payment.
- The custom-cake form marks every required detail with an asterisk, including design notes and an inspiration image. A selected Cake Inspiration photograph satisfies the image requirement; otherwise an upload is required. Blank or whitespace-only design notes are rejected by the form and API. The form explains that inspiration guides handmade designs and exact replicas cannot be promised.
- Admin → Cake form settings manages sizes, starting prices, serving guides, shape notes, classic/elevated flavour combinations and pricing notes. Flavours are optional, and choosing one group clears the other. There is no separate filling field; the complete flavour combination includes it. Elevated flavours display an additional-charge note. Menu changes persist in the database and preserve existing requests. Concurrent edits require reloading the latest menu before saving.
- Inspiration images accept JPG/PNG/WebP up to 2 MB. The server validates file signatures. Private images and historical payment documents remain protected by ownership or bakery permissions.
- Forms show validation and API errors, preserve failed input and prevent duplicate clicks. Stable submission IDs protect order/request retries. Network failures, timeouts, permission failures, expired sessions and rate limits have readable messages. A failed refresh after a successful save is reported separately so the UI does not ask the user to submit a saved record again.
- Sessions use an HTTP-only cookie. Tokens and customer records are not stored in browser storage. Only an opaque retry UUID and a numeric payment order ID are kept per tab; guest codes remain out of session storage. Payment recovery uses protected HTTP-only cookies, with Customer recovery bound to the same signed-in account.

Payment confirmation and printable receipts are implemented in the website. [Brevo customer and business email](docs/brevo-email.md) is implemented in the backend and disabled until a verified sender and API key are configured. SMS, WhatsApp, dashboard notifications and password-recovery email are outside this integration. Historical EFT API support is disabled by default and enabled only explicitly for test fixtures with `Payments:LegacyEftEnabled`; it is not offered in the product interface.

## Checks

```sh
npm run lint
npm test
npm run format:check
npm run build
npm run test:e2e
```

Browser tests use explicit API fixtures to test rendering and failure handling. To run the real HTTP/database/browser suite with both repositories checked out beside each other:

```sh
dotnet build ../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API.slnx
npm run test:integration
```

The integration runner starts an isolated ASP.NET Core process with a disposable SQLite database, random signing key and test-only Admin credentials. It never uses the real SQL Server connection. The suite covers server-priced checkout, private proofs, roles/ownership, duplicate acceptance and submission, payment verification, unpaid-handover guards, registration/profile persistence, feedback moderation and blocked dates. SQL Server migrations must also be validated against the deployment database.

## Hosting

Use HTTPS and serve the frontend and `/api` from the same origin, or from same-site subdomains with explicit credentialed CORS origins configured on the API. The cookie deliberately uses `SameSite=Strict`; a standalone GitHub Pages domain talking to an unrelated API domain is not a supported authenticated deployment.

For a single ASP.NET Core host, build the frontend and copy the contents of `dist/` into the API's `wwwroot/` before publishing the API. Preserve its `wwwroot/uploads/` media directory. The API serves the root `index.html`; hash navigation supports page reloads. Alternatively configure an HTTPS reverse proxy for `/api` and `/uploads`. Use persistent storage for uploads and configure the SQL Server connection and JWT key through the hosting secret store.

CI checks and packages the build; automatic GitHub Pages publishing has been removed because the website now needs its backend. `VITE_BASE_PATH` remains available for subpath asset builds. `npm run test:pages` verifies asset paths after building with `/K-Sweet-Kreations-Co-React-Website/`.

See [API contracts and configuration](docs/backend-integration.md) for the integration boundary. Repository branching and commit conventions are in [AGENTS.md](AGENTS.md).

Railway releases run only after changes merge into GitHub main and pass checks. The frontend release pins the exact backend main commit; see [release process](docs/railway-deployment.md#releases-from-github-main).
