# Brevo transactional email

Customers and the bakery receive service emails through Brevo. WhatsApp and dashboard notifications are outside this change.

Email HTML now uses the storefront's purple/lavender palette, supplied logo, serif headings, detail panels, dark call-to-action buttons, collection information and social links. Inline styles and presentation tables provide email-client fallbacks; Georgia/Arial keep it readable where web fonts are unsupported. The plain-text message is preserved. Customer links open orders/requests, enquiry links open Contact, and business links open the authenticated workspace. Test-store notices remain prominent.

The shared backend renderer is `BakeryEmailTemplate`. Automated tests cover safe HTML escaping, correct destinations, retained payment/collection details and representative previews. No test message is sent when generating previews. Existing delivered emails are unchanged; new and retried messages use the new renderer.

## Account setup

1. Create a [Brevo account](https://www.brevo.com/) and complete its account activation requirements.
2. Add and verify a sender in Brevo. Authenticate a business domain you control for production sending; use Brevo's current DNS instructions. The bakery's receiving address can remain a Gmail address.
3. Create an API key in Brevo's SMTP & API settings. Keep it out of chat, source code, screenshots, and frontend environment variables.
4. Run this from the React repository in PowerShell:

   ```powershell
   ./tools/Configure-Brevo.ps1
   ```

   The script asks for the verified sender and a hidden API key, checks that the sender is active, and stores configuration in the sibling API project's .NET user secrets. It does not send an email. The default business recipient is `prospa.bongumusa@gmail.com` and the default website URL is `http://127.0.0.1:5173`.

5. Apply the backend `BrevoEmailOutbox` migration to the intended database before enabling email. Local SQL Express has been migrated during implementation. Azure must be migrated separately during an authorized deployment.
6. When ready for new events to send real emails, run:

   ```powershell
   ./tools/Configure-Brevo.ps1 -EnableSending
   ```

   Restart the local API. Events created while disabled are not queued or backfilled. Avoid real customer addresses in local test orders after enabling sending.

For production, use the real website URL (HTTPS), configure the settings below in the backend hosting environment, and restart the API. Local `.NET user secrets` are not deployed to Azure. A background worker requires the API process to remain running; use suitable hosting/Always On or a dedicated worker for timely production delivery.

## Settings

| Key                   | Purpose                                                                               |
| --------------------- | ------------------------------------------------------------------------------------- |
| `Brevo:Enabled`       | Defaults to false. Enables event capture and the delivery worker.                     |
| `Brevo:ApiKey`        | Backend secret only.                                                                  |
| `Brevo:SenderEmail`   | Active, verified Brevo sender.                                                        |
| `Brevo:SenderName`    | Defaults to K Sweet Kreations Co.                                                     |
| `Brevo:BusinessEmail` | Bakery inbox for payment, request and cancellation alerts; also the reply-to address. |
| `Brevo:WebsiteUrl`    | Public frontend base URL. No query, fragment, or embedded credentials.                |

Environment variable equivalents use double underscores, for example `Brevo__ApiKey`.

## Events

- Saved orders: customer acknowledgement that payment is still required. Not a payment receipt or confirmed booking.
- Verified/completed payments: customer receipt with amount, remaining balance and current order/collection status; separate business alert. Pending or failed checkout attempts never generate a success receipt. Stitch sandbox payments are explicitly labelled TEST PAYMENT.
- Custom cake requests: customer acknowledgement and business request-to-quote alert.
- Issued quotes: customer notification with price, expiry and acceptance/payment instructions.
- Request review, acceptance and decline: customer status updates; accepted quotes also alert the bakery.
- Collection approval and order status changes, including ready for collection: customer update.
- Cancellation requests: customer acknowledgement and business review alert; no suggestion that cancellation/refund is already approved.
- Contact enquiries: customer acknowledgement and business alert. The business reads the enquiry in its existing workspace.

Guests open the tracking page and enter their saved tracking code. Codes remain hashed in order records and are not included in email or stored in the outbox. These emails do not introduce passwordless account access or guest tracking-code recovery. Signed-in customers use My orders. Business links require the existing team login.

Scheduled balance reminders, quote-expiry reminders, marketing campaigns, and password reset emails are not part of this implementation.

## Delivery and duplicate prevention

Business changes and their email outbox rows commit in the same database transaction. Sending happens afterwards, independently: a provider failure never reverses or duplicates an order or payment. Stable event keys have a unique index; event generation is based on changes, not browser reloads or duplicate gateway callbacks. No email content, customer addresses, API keys, or guest codes are logged by the delivery worker.

A worker checks every 30 seconds and processes up to ten records. Atomic database leases prevent two instances from sending the same record simultaneously. Each delivery has a stable UUID passed as Brevo's idempotency key. Quota/rate rejections are deferred; temporary/ambiguous sends are retried within a conservative ten-minute window. If a process was down beyond that window after a potentially accepted send, the row becomes `Uncertain` instead of automatically risking a duplicate after the provider's idempotency window expires.

`EmailDeliveries` states:

- `Pending`: queued or waiting to retry.
- `Sending`: leased by a worker; the lease expires after two minutes.
- `Accepted`: Brevo accepted the request, or confirmed it already accepted that idempotency key. This is **not proof of inbox delivery**.
- `Failed`: permanent rejection, such as invalid credentials or sender configuration.
- `Uncertain`: provider logs must be checked before any manual resend.

Review delivery/bounce information in Brevo's transactional email logs. Delivery/bounce webhooks are not configured in this release. After correcting a permanent failure, an operator may reset its outbox row to `Pending`; for `Uncertain` rows, first verify whether Brevo already sent it. There is intentionally no automatic resend button or notification dashboard.

The outbox contains recipient addresses and message content. Limit database access and apply the business's retention policy to message content while retaining event keys needed for deduplication. Provider acceptance and email transport do not guarantee inbox delivery.

Free-plan email limits apply to **both** business and customer sends. One order can create several service emails. If a daily quota is exhausted, messages can be delayed until credits are available. Monitor account usage; consider a paid tier as volume grows.

## Validation

Backend automated tests exercise customer/guest routing, verified-payment-only receipts, request/quote/cancellation events, rollback atomicity, disabled sending, provider acceptance, rate limiting, permanent rejection, timeouts, idempotent retries, lease recovery and HTML escaping. HTTP uses a test handler; no real email is sent by these tests.

Official references: [Transactional API](https://developers.brevo.com/reference/send-transac-email), [idempotency](https://developers.brevo.com/docs/heterogenous-versions-batch-emails), [plans](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans).
