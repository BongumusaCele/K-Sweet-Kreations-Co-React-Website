export default function TestStoreNotice({ enabled }) {
  if (!enabled) return null
  return (
    <div className="test-store-notice" role="status">
      <strong>Test store · Stitch sandbox · No real payments.</strong> Orders
      are for testing only. Emails are sent to the addresses entered.
    </div>
  )
}
