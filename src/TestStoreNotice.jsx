export default function TestStoreNotice({ enabled, emailPreview = false }) {
  if (!enabled) return null
  return (
    <div className="test-store-notice" role="status">
      <strong>Test store · Stitch sandbox · No real payments.</strong> Orders
      are for testing only.{' '}
      {emailPreview
        ? 'Emails are captured locally and are not sent.'
        : 'Emails are sent to the addresses entered.'}
    </div>
  )
}
