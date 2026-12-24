import Dialog from './Dialog'
import { useEffect, useState } from 'react'
import { Action, AsyncForm } from './Forms'
import { api } from './api'
import { money } from './data'
import { PolicyLinks } from './Policies'

export function CheckoutReview({ review, email, onEdit, onConfirm, busy }) {
  useEffect(() => {
    const title = document.getElementById('checkout-review-title')
    title?.focus()
    title?.scrollIntoView({ block: 'start' })
  }, [])
  return (
    <section
      className="panel checkout-review"
      aria-labelledby="checkout-review-title"
    >
      <ol className="checkout-steps" aria-label="Checkout steps">
        <li>1. Details</li>
        <li aria-current="step">2. Review</li>
        <li>3. Payment</li>
      </ol>
      <p className="eyebrow">REVIEW BEFORE PAYMENT</p>
      <h2 id="checkout-review-title" tabIndex={-1}>
        Review your order
      </h2>
      <p>
        No payment has been taken. Check your details before saving the order
        and continuing to secure payment.
      </p>
      <dl className="review-details">
        <dt>Contact</dt>
        <dd>
          {review.values.name}
          <br />
          {review.values.phone}
          <br />
          {review.values.email || email}
        </dd>
        <dt>Collection</dt>
        <dd>
          {review.values.date} at {review.values.time}
          <br />
          Migson Manor, Lenasia South. Your time is subject to bakery approval.
        </dd>
        {review.values.instructions && (
          <>
            <dt>Instructions</dt>
            <dd>{review.values.instructions}</dd>
          </>
        )}
      </dl>
      <h3>Your selection</h3>
      {review.items.map((item) => (
        <p key={item.id}>
          {item.name} × {item.quantity}{' '}
          <strong>{money(item.price * item.quantity)}</strong>
        </p>
      ))}
      <p className="review-total">
        Total to pay: <strong>{money(review.total)}</strong>
      </p>
      <p>
        Collection only. No delivery fee. If payment fails or is interrupted,
        your saved order can be reopened and paid without placing it again.
      </p>
      <PolicyLinks />
      <p className="muted">
        By confirming, you accept the ordering policies. Payment receipt and
        booking confirmation are separate updates.
      </p>
      <div className="button-row">
        <button
          type="button"
          className="button outline"
          disabled={busy}
          onClick={onEdit}
        >
          Edit details
        </button>
        <Action className="button dark" onClick={onConfirm}>
          Confirm order and choose payment
        </Action>
      </div>
    </section>
  )
}

export function GuestRecovery() {
  const [message, setMessage] = useState('')
  return (
    <AsyncForm
      onSubmit={async (values) => {
        const result = await api('/website/guest/recover', {
          method: 'POST',
          body: {
            email: values.email.trim().toLowerCase(),
            reference: values.reference.trim().toUpperCase(),
          },
          quietUnauthorized: true,
        })
        setMessage(result.message)
      }}
    >
      <h2>Lost your tracking link?</h2>
      <p>
        Request a new private link using the email and reference from your
        confirmation. No account is needed.
      </p>
      <label className="field">
        <span>Order email address</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={150}
          required
        />
      </label>
      <label className="field">
        <span>Order or request reference</span>
        <input
          name="reference"
          placeholder="KSK-000123 or REQ-000123"
          maxLength={30}
          required
        />
      </label>
      <button className="button outline">Email me a tracking link</button>
      {message && (
        <p className="soft-note" role="status">
          {message}
        </p>
      )}
    </AsyncForm>
  )
}

export function LocalEmailPreview({ notify }) {
  const [emails, setEmails] = useState([]),
    [error, setError] = useState(''),
    [selected, setSelected] = useState(null)
  async function load() {
    try {
      setEmails(await api('/admin/local-emails'))
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  useEffect(() => {
    let active = true
    api('/admin/local-emails')
      .then((data) => {
        if (active) setEmails(data)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [])
  function privateLink(email) {
    const match = email.textBody.match(/View your order securely: (.+)/)
    if (!match) return null
    const url = new URL(match[1].trim())
    return url.origin === location.origin && url.hash.startsWith('#track/link.')
      ? url.href
      : null
  }
  return (
    <section className="panel">
      <h2>Local test emails</h2>
      <p className="soft-note">
        These are the local notification records. The store banner indicates
        whether email sending is enabled. For customer testing, copy a private
        tracking link into a separate private/incognito browser window.
      </p>
      <Action className="button outline" onClick={load}>
        Refresh test emails
      </Action>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!emails.length && (
        <p>
          No test emails yet. Place a guest order or request a quote to generate
          them.
        </p>
      )}
      {emails.map((email) => (
        <article className="enquiry-row" key={email.id}>
          <h3>{email.subject}</h3>
          <p>
            To: {email.recipient} · {new Date(email.createdAt).toLocaleString()}
          </p>
          <div className="button-row">
            <button
              className="button outline"
              onClick={() => setSelected(email)}
            >
              Preview email
            </button>
            {privateLink(email) && (
              <Action
                className="button outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(privateLink(email))
                  notify('Private tracking link copied.')
                }}
              >
                Copy private tracking link
              </Action>
            )}
          </div>
        </article>
      ))}
      {selected && (
        <Dialog
          labelledBy="email-preview-title"
          onClose={() => setSelected(null)}
        >
          <h2 id="email-preview-title">{selected.subject}</h2>
          <iframe
            title="Local email preview"
            sandbox=""
            srcDoc={selected.html}
            className="email-preview-frame"
          />
        </Dialog>
      )}
    </section>
  )
}
