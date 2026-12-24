# Local checkout testing

Run `./tools/Start-LocalStore.ps1` from PowerShell, then open
http://localhost:5173. Stop these preview processes with
`./tools/Stop-LocalStore.ps1`. Both scripts preserve the local database.
To add the four sample products, run `./tools/Seed-LocalPreview.ps1`.

The preview uses a separate SQLite database on API port 5090. Admin login
details are in `.deployment-private/local-preview-admin.json`, outside version
control. No Railway deployment is performed. To send real notifications using
your existing verified Brevo settings, start with
`./tools/Start-LocalStore.ps1 -SendEmails`. Earlier captured demo emails are
excluded; only notifications created after sending was first enabled qualify.

## Try the customer journey

1. Use a private browser window to shop as a guest.
2. Add a product, enter collection details and review the order.
3. Confirm the order, choose Cards, Apple Pay or Google Pay, then select Pay now.
4. Stitch handles sandbox payment. Wallet availability depends on the device,
   browser and account setup; card fallback remains available.
5. Return to the saved order to check payment status or retry a failed payment.
   An active payment must be checked or cancelled before choosing another method.

Sign in as Admin in a separate window and open **Test emails** to view captured
customer and business notifications. The store banner shows whether real email
sending is enabled; the default startup captures notifications without sending.
Copy a customer email's private link into the guest window to open its order.
Links expire after 14 days; the original tracking code remains available, and
the tracking page can request another link using the order reference and email.

Manual guest lookup now asks for both the order/request reference and the
**Guest access code**. Existing private links still open directly. References
keep the `KSK-000123` (order) and `REQ-000045` (request) formats. Payment retries
keep the same order reference. An order made from a quotation also displays its
original request reference. Existing records are not renumbered.

The local database includes an unpaid demo order used to verify this flow.
Payment icons use SVG assets from https://cdn.simpleicons.org.
