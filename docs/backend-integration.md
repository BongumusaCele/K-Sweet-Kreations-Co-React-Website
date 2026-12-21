# Website API integration

The website uses the ASP.NET Core API in the sibling `K-Sweet-Kreations-Co-Web-API` checkout. The development proxy forwards `/api` and `/uploads` to port 5088. The public API base defaults to `/api`; override `VITE_API_URL` at build time only when using a configured same-site API origin.

## Identity

| Method    | Path                 | Purpose                                                                            |
| --------- | -------------------- | ---------------------------------------------------------------------------------- |
| POST      | `/api/Auth/register` | Customer registration with fullName, email, phoneNumber, password, confirmPassword |
| POST      | `/api/Auth/login`    | Email/password sign-in; sets HTTP-only session cookie                              |
| GET / PUT | `/api/Auth/me`       | Current account / save name and phone                                              |
| POST      | `/api/Auth/logout`   | Revoke session and clear cookie                                                    |
| POST      | `/api/Auth/staff`    | Admin creates Staff account                                                        |

The frontend uses `credentials: include`, never reads the JWT, and restores account identity through `/Auth/me`. The API validates session revocation, expiry, active-account state and current role on each authenticated request. Cookies are secure outside Development/Testing; HTTPS must reach the API correctly through any hosting proxy. Configure forwarded headers only for the deployment's trusted proxies.

## Website contract

`GET /api/website` returns catalogue, blocked dates and published feedback to anonymous users. Customers additionally receive only their own requests and orders. Admin/Staff receive bakery operational records. The server constructs response DTOs rather than returning tracked account entities or password hashes.

Admin additionally receives `customers` and `staff` account directories, including accounts with no orders or requests. Other roles receive empty directory arrays. Shared records refresh after saves, on navigation, on window focus or reconnection, and every 30 seconds while the page is visible and online. Failed refreshes retain existing records and show a retry message.

All mutations are explicit API operations; there is no endpoint accepting a replacement browser store.

| Method       | Website path                   | Access                                                                                            |
| ------------ | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| POST         | `/orders`                      | Guest or Customer; contact, collection, product IDs/quantities and submissionId; guests add email |
| POST         | `/requests`                    | Guest or Customer; multipart request fields, submissionId, optional image file; guests add email  |
| POST         | `/requests/{id}/quote`         | Admin/Staff; amount and notes                                                                     |
| PATCH        | `/requests/{id}/status`        | Admin/Staff; Under review / Declined                                                              |
| POST         | `/requests/{id}/respond`       | Owning Customer; Accepted / Declined                                                              |
| POST         | `/orders/{id}/approve-slot`    | Admin/Staff                                                                                       |
| PATCH        | `/orders/{id}/status`          | Admin/Staff; sequential progress, Admin-only cancellation                                         |
| POST         | `/orders/{id}/cancel`          | Owning Customer; request cancellation                                                             |
| POST         | `/orders/{id}/proof`           | Owning Customer; multipart reference and image file                                               |
| PATCH        | `/payments/{id}/verify`        | Admin; Verified / Rejected                                                                        |
| GET          | `/payments/{id}/proof`         | Owning Customer or Admin/Staff                                                                    |
| GET          | `/guest`                       | Tracking-code holder; that guest's order and/or quote request                                     |
| POST         | `/guest/requests/{id}/respond` | Tracking-code holder; Accepted / Declined                                                         |
| POST         | `/guest/orders/{id}/cancel`    | Tracking-code holder; request cancellation                                                        |
| POST         | `/guest/orders/{id}/proof`     | Tracking-code holder; multipart reference and proof file                                          |
| POST         | `/claim`                       | Customer; `{ code }` adds that guest order/request to the account                                 |
| POST / PUT   | `/products`, `/products/{id}`  | Admin                                                                                             |
| PUT / DELETE | `/blocked/{yyyy-MM-dd}`        | Admin                                                                                             |
| POST         | `/enquiries`                   | Public                                                                                            |
| PATCH        | `/enquiries/{id}/status`       | Admin/Staff                                                                                       |
| POST         | `/reviews`                     | Customer                                                                                          |
| PATCH        | `/reviews/{id}/status`         | Admin; Published / Hidden                                                                         |

Paths in this table are relative to `/api/website`. Add/Edit Product uses multipart `POST /products/upload` or `PUT /products/{id}/upload`, with the product fields and an optional JPG/PNG/WebP `file` up to 2 MB. Editing without a file preserves the existing photograph. Numeric prices use a dot decimal separator regardless of server locale. The existing JSON product endpoints and Admin-only `/api/ProductImages/upload` remain available for API clients. Private inspiration images use `/api/CustomCakeImages/{id}/file`.

EFT proofs accept PDF/JPG/PNG/WebP files up to 5 MB. The API checks the actual file signature as well as extension and size. Proof downloads require the owning Customer or Admin/Staff session; PDFs download as attachments. Azure uploads use private Blob containers through the API, with stable website media URLs and no storage credentials in frontend code.

Order/request submissions use a stable UUID. Retrying the same payload reuses the saved submission; changing details under an already saved UUID returns a conflict. Mutations use serializable database transactions, and database uniqueness protects quotation/request conversion and bank references. Payment states are derived from verified payments independently of order progress. Order changes record account IDs in status-history notes.

Errors are ASP.NET validation problem responses or JSON problem/message responses. The client handles 400/401/403/404/409/413/429, timeouts and network errors. Private responses use `Cache-Control: no-store`. Forms retain input on failure and only display success after the API accepts a mutation.

## Migration and deployment

### Gateway checkout and recovery

The website uses gateway-only checkout. `POST /api/stitch/orders/{id}/checkout` creates or resumes one active attempt using a server-calculated amount. `GET /api/stitch/orders/{id}` returns the owned order/receipt; `/check` and `/cancel` verify or cancel the attempt. Customer cookies or a guest `X-Tracking-Code` are required. `GET /api/stitch/requests/{id}/order` resolves the owning customer's accepted quotation into its order for deposit payment.

The hosted link includes a registered `redirect_url` pointing at `/payment-return`. The development app recognises this pathname; the single-host API redirects it to the internal `#payment-return` view. Returning never counts as payment proof: the API verifies provider state, amount, payment ID and merchant reference before recording payment. A paid order with an approved collection time confirms automatically; otherwise the receipt shows payment received and collection still awaiting approval. Custom deposits and remaining balances remain separate attempts on the same order.

Protected HTTP-only `ksk_pay_{orderId}` cookies, scoped to `/api/stitch` with `SameSite=Lax`, support `GET /api/stitch/return-context`. Customer recovery requires the same signed-in account; guest recovery revalidates the tracking capability. The per-tab numeric order ID selects the correct order when several tabs have payments in progress. A failed checkout start preserves recovery cookies and the already saved order. Browser Back, retries, cancelled/expired links and uncertain responses never blindly create another active attempt.

Historical EFT submission endpoints are disabled by default (`Payments:LegacyEftEnabled=false`) and have no customer/admin UI. The disposable integration runner explicitly enables them to arrange historical fixture records. Admin cancels an active gateway checkout through `POST /api/stitch/team/orders/{id}/cancel` before approving order cancellation. See [Stitch checkout setup](stitch-test-payments.md) for local and explicitly enabled hosted sandbox configuration and signed webhook setup.

Admin can confirm deletion from the Products list via `DELETE /api/website/products/{id}`. The product disappears from all catalogue snapshots and cannot be purchased, edited or assigned new photographs. Deletion is idempotent and preserves the database row and existing media for historical orders. Staff and Customer requests are forbidden. Apply the `ProductDeletion` migration before deploying this API version; it adds a nullable deletion date without changing existing products.

## Cake inspiration

The website snapshot includes `inspirations`. Anonymous visitors, Customers and Staff receive only published entries with public titles, design descriptions, photographs, size, servings, flavour, filling and the original price paid. Source order IDs and publication approval are available only to Admin. Customer contact details, private request notes, inspiration uploads and payment proofs are not included in public entries.

Admin creates entries with multipart `POST /api/website/inspirations` and edits them with `PUT /api/website/inspirations/{id}`. Fields are `orderId`, `title`, `description`, `size`, `servings`, `flavour`, `filling`, `published` and `publicationApproved`. Optional repeated `files` fields accept up to five JPG/PNG/WebP finished-cake photographs, each up to 2 MB. A new entry requires a photograph; replacement uploads replace the entire set, and editing without files retains the current set. Only collected, fully paid custom orders are eligible, with one entry per order. The API derives `pricePaid` from the paid order total and requires explicit publication approval before publishing. Setting `published=false` hides an entry.

The quote request form accepts an optional `inspirationId`. The API checks that the selected entry is still published and records its ID and title in the saved design notes; the customer can change cake preferences and must receive a new quotation. Design notes are required and cannot be whitespace. A valid inspiration-image upload is required unless a published `inspirationId` supplies the photograph. Original prices do not determine the new quote. The form explains that inspiration does not guarantee an exact replica. Apply the additive `CakeInspiration` migration before deploying either repository. The migration has been applied only to the local SQL Express database; Azure deployment needs a separate migration and release.

## Guest ordering

Browsing, checkout, quote requests, EFT proof and tracking need no account. `POST /orders` and `POST /requests` return `200` with `{ id, reference, trackingCode }`; signed-in Customers receive `trackingCode: null`. A guest's tracking code is 12 random Crockford base32 characters shown as `XXXX-XXXX-XXXX`. The API stores only its SHA-256 hash, so it is shown once per successful submission: a retry of the same submission returns the same record with a replacement code. Guest endpoints read the code from the `X-Tracking-Code` header, never the URL, and use the `identity` rate limit. The website's private link `#track/CODE` keeps the code in the URL fragment, which browsers do not send to the server. An accepted guest quote's order shares the request's code. Guest views omit authenticated proof and inspiration-image URLs.

A signed-in Customer links guest records with `POST /claim` and the tracking code. Matching by email is deliberately not used: email ownership is not verified, so it would let anyone register with someone else's address and see their orders. Records already linked to another account return `409`. Bakery accounts cannot place customer orders (`403`), and a request carrying an expired session cookie returns `401` instead of silently becoming a guest order.

Apply the backend's `GuestOrdering` migration before deploying this version. It makes `CustomerId` nullable on orders and requests and adds `GuestEmail`, `TrackingCodeHash` (indexed) and the submission `RecordId`; existing records are unchanged.

Apply the backend's `WebsiteIntegration` and `RetrySafeSubmissions` migrations before starting this frontend against an existing database. They add website fields, reviews, blocked dates, submission receipts and uniqueness constraints, rename the stored Consultant role to Staff, and align historical statuses. Historical duplicate bank references or multiple orders for one request cause a migration failure with a review instruction rather than silent deletion. Existing payment-stage orders return to Awaiting confirmation and require collection approval; payment records retain their amounts and verification states.

The older Products, Enquiries, CustomCakeRequest, Quotations, CustomerOrders and Payments controller classes are marked `NonController` and no longer expose the incompatible HTTP contract. They remain temporarily for historical regression tests. Consumers of the former endpoints must move to the routes above. Historical ConsultantId database column names are retained to preserve relationships; the active application role is Staff.

Keep production SQL Server, signing keys and uploaded media outside disposable build outputs. Set exact CORS origins when needed; wildcard credentialed CORS is not used. Request/identity rate limits are configurable. The Testing environment creates a disposable SQLite schema only for automated tests and must not be used for deployment.

Brevo transactional email for customers and the bakery uses a persistent backend outbox committed with order/payment changes. Sending is disabled until its sender, backend API key, business inbox and website URL are configured. Apply `BrevoEmailOutbox` before enabling it. See [email setup and delivery behaviour](brevo-email.md). No dashboard or WhatsApp notifications were added.

Public payment-provider callbacks, password-recovery email, staff MFA, quantitative slot capacity and bakery-approved content still require launch configuration/development. No automatic refund or delivery workflow is implemented.

## Editable custom cake menu

GET /api/website includes cakeMenu for all visitors. Its initial menu is transcribed from the owner's December 2026 menu: nine size/package choices, four classic flavour combinations and seven elevated combinations. data/cake-menu.json is the browser test fixture; the API embeds its initial menu in Data/cake-menu-defaults.json. Saved settings always take precedence over these defaults.

Only Admin can PUT /api/website/cake-menu. Send revision, sizes (name, nullable startingPrice, servings, note), classicFlavours, elevatedFlavours, elevatedNote and pricingNote. The server returns the saved menu with a new revision. Stale revisions return 409. There must be 1-50 uniquely named sizes and up to 50 unique flavours per group, with no flavour duplicated across groups. Names, prices, lengths and notes are validated by the API as well as the form.

Apply the additive CakeMenuSettings migration for the correct provider before releasing. SQL Server uses EditableCakeMenuSqlServer; PostgreSQL uses EditableCakeMenu. The table stores one versioned menu and does not rewrite existing requests, orders, quotations or prices. SQL Server schema generation has its own design factory so developer settings cannot accidentally select PostgreSQL.

The customer form has two optional flavour lists sharing a single selection. New quote requests may omit both flavour and filling; an unspecified flavour is stored as To be discussed. The separate filling control is removed. The API still accepts optional filling from older clients and retains historical filling details. Menu prices are guidance only: final pricing remains a manually reviewed quotation.
