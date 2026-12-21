# Stitch Express test payments

This integration implements the supplied Stitch Express OpenAPI 1.0 contract. It uses the Express REST API, not the Enterprise GraphQL API. It accepts only test client IDs. Local Development with a local SQL Server database and the isolated Testing environment remain supported; a hosted sandbox additionally requires the explicit settings below. Live credentials remain blocked.

## Hosted Railway sandbox

The owner explicitly approved using the existing test credentials on the Railway test store. `tools/Configure-RailwayStitchSandbox.ps1` verifies the local test client, registers the hosted HTTPS `/payment-return` URL and signed `/api/stitch/webhook`, and transfers only the test credentials/signing secret into private Railway backend variables. It never prints credentials or creates a payment link. Existing return URLs are preserved; reaching Stitch's five-URL limit stops setup rather than deleting another integration's callback.

Hosted sandbox checkout requires:

- `Stitch__Enabled=true` and a `test-` client ID with its secret.
- `Stitch__AllowHostedSandbox=true` and `Website__TestMode=true`.
- `Website__PublicUrl` set to the hosted HTTPS origin, and `Stitch__ReturnUrl` set to that same origin's `/payment-return`, without query, fragment or embedded credentials.
- The registered webhook's signing secret in `Stitch__WebhookSecret` for signed provider updates.

Hosting remains Production for secure cookies; the store/payment mode is sandbox. The banner explains that no real money is collected and that email notifications are real. Only use addresses you own or have permission to test. Test orders and payments persist in the test database. Emails are labelled `[TEST STORE]`, and test receipts do not represent real funds or an order to be fulfilled. Separate these records before a commercial launch.

## Local setup

1. Apply the backend's additive `StitchTestPayments` migration to the local database.
2. Run `powershell -NoProfile -File tools/Configure-StitchTest.ps1` from this repository. Enter the test client ID, then the secret in the hidden-input prompt. The script checks authentication and saves configuration in the API's .NET user-secrets store. It does not write credentials to source files or print tokens.
3. Restart the API. `GET /api/stitch/availability` should return `{ "enabled": true, "testMode": true }`.
4. Run `./tools/Register-StitchTestReturn.ps1` to register `/payment-return` callback URLs and save `Stitch:ReturnUrl`. Restart the API. The hosted link passes this registered callback in `redirect_url`. Use a path-based callback, not a URL fragment: the hosted checkout adds reference/payment query parameters while moving between its pages.
5. Choose **Continue to payment** at checkout, or **Pay now** on a saved order. The order is persisted first, then Stitch opens in the same tab. Accepting a custom quote takes the customer to their deposit payment.
6. Complete the provider's test checkout. On return, the app verifies the payment with the API and shows a receipt or a saved unpaid order. Browser redirect parameters never count as proof of payment. Pending attempts are checked periodically for up to 90 seconds and on window focus; a manual status check remains available.

The server calculates the full amount for standard orders, the rounded 50% custom deposit, and the exact outstanding balance. Amounts are sent in cents; payments below R1 require bakery assistance. Test payments are labelled `Stitch test`. A paid-and-approved order confirms automatically; a receipt explains when collection approval is still pending. Receipts can be printed. Brevo email is configured separately; hosted sandbox emails are explicitly labelled.

The checkout keeps an opaque per-tab submission UUID until order saving succeeds. Payment recovery uses Data Protection-protected `ksk_pay_{orderId}` cookies: HTTP-only, `SameSite=Lax`, limited to `/api/stitch`, and expiring after 14 days. Customer contexts require the same account; guest contexts are checked against their tracking capability. Per-tab storage contains only the numeric order ID and retry UUID, never guest codes or customer details. Recent recoverable orders appear on guest order lookup.

## Webhooks

`POST /api/stitch/webhook` uses the official Svix .NET library to verify signatures against the raw body. It also verifies the link, payment ID, amount, merchant reference and paid state using the authenticated Express API before recording money. Provider payment IDs and delivery IDs are unique, and repeated confirmations do not duplicate payment records.

Localhost cannot receive Stitch's public webhook deliveries. Automatic verification on browser return works without webhooks. A server worker also reconciles active checkouts every 30 seconds in batches of at most ten, using the same verified/idempotent crediting logic. This records a completed payment even if the customer closes the browser. A rotating cursor prevents old pending orders from starving newer ones, and rate-limit responses stop the current batch.

For immediate provider-pushed updates, configure a publicly reachable HTTPS endpoint forwarding to the local test API, then run:

```powershell
./tools/Register-StitchTestWebhook.ps1 -Url 'https://your-test-host.example/api/stitch/webhook'
```

The script registers a new endpoint and stores its signing secret in user secrets. It never removes or replaces existing endpoints. Restart the API after registration. An existing URL returns a conflict; retrieve/manage it in Stitch instead of repeatedly registering it. Without a configured signing secret, the webhook endpoint returns 503; invalid signatures return 401.

## Ownership, retries and failures

- Checkout, status and cancellation endpoints require the owning Customer cookie or the guest's `X-Tracking-Code`. Staff/Admin cannot initiate customer payments, and expired cookies do not silently become guest access.
- Each active checkout reserves its server-calculated amount. Repeated clicks reuse the reservation and link. The customer/admin UI no longer offers EFT or manual verification. Historical EFT endpoints are disabled by default; the isolated regression runner explicitly enables them only to arrange historical fixture data.
- A network failure or uncertain response keeps the reservation. Status checking reconciles it by its unique merchant reference without sending another create request. If no link can be found, bakery review is required; do not assume a timed-out attempt failed.
- Cancel through the provider before starting another checkout. Expired/cancelled attempts do not count as payments. Admin order cancellation first cancels an active checkout; if the provider reports processing, cancellation waits. Late paid events still require verification and may need review for a closed order or changed balance.
- Webhook notifications and manual checks share the same idempotent crediting logic. Cancelled orders or overpayments are never silently credited; manual refund/reconciliation remains a separate workflow.

## API routes

| Method | Route                              | Purpose                                               |
| ------ | ---------------------------------- | ----------------------------------------------------- |
| GET    | `/api/stitch/availability`         | Whether sandbox checkout is configured                |
| POST   | `/api/stitch/orders/{id}/checkout` | Create or resume a server-priced checkout             |
| POST   | `/api/stitch/orders/{id}/check`    | Verify provider status and record a confirmed payment |
| POST   | `/api/stitch/orders/{id}/cancel`   | Cancel/reconcile the current checkout                 |
| POST   | `/api/stitch/webhook`              | Receive signed `payment.paid` events                  |

References: [Express API setup](https://support.express.stitch.money/hc/en-us/articles/52635905708305-Getting-started-with-the-Stitch-Express-API), [official test-payment guide](https://support.express.stitch.money/hc/en-us/articles/52813974171153-Completing-a-test-card-payment-in-an-Express-API-integration), [Svix verification library](https://docs.svix.com/receiving/verifying-payloads/how).
