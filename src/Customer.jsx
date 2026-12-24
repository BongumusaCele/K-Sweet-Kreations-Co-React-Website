import { CakeChoices } from './CakeMenu'
import { CheckoutReview, GuestRecovery } from './CheckoutFlow'
import { useEffect, useId, useRef, useState } from 'react'
import { assetUrl } from './assets'
import { money } from './data'
import { useWebsite } from './useWebsite'
import { AsyncForm, Action } from './Forms'
import StitchPayment from './StitchPayment'
import { RecentPayments } from './PaymentPage'
import { api } from './api'
import { SocialLinks } from './Branding'
import { PolicyLinks } from './Policies'
import {
  paymentPath,
  checkoutSubmission,
  clearCheckoutSubmission,
} from './paymentClient'
import {
  addDays,
  today,
  slots,
  collectionError,
  cartTotal,
  depositAmount,
  outstandingAmount,
  paymentState,
  quoteExpired,
  validateImage,
} from './rules'

const formatTime = (value) =>
  new Date(value).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })
const phonePattern = String.raw`\+?(?=(?:.*[0-9]){7})[0-9 \(\)\-]{7,20}`
// onSignedIn runs after a successful sign-in or registration, e.g. to add a guest order to the account.
export function Account({ go, pending, notify, onSignedIn }) {
  const { user, login, logout, saveProfile } = useWebsite()
  const [mode, setMode] = useState('login')
  if (user)
    return (
      <div className="account-layout">
        <aside className="panel">
          <div className="avatar">{user.name.slice(0, 1)}</div>
          <h2>{user.name}</h2>
          <p>{user.role} account</p>
          {user.role === 'Customer' && (
            <button className="button dark" onClick={() => go('tracking')}>
              My orders & quotes
            </button>
          )}
          <Action className="text-button" onClick={logout}>
            Sign out
          </Action>
        </aside>
        <AsyncForm
          onSubmit={async (f) => {
            await saveProfile({ name: f.name.trim(), phone: f.phone.trim() })
            notify('Profile updated.')
          }}
        >
          <h2>Your details</h2>
          <Field
            label="Full name"
            name="name"
            defaultValue={user.name}
            minLength={2}
            maxLength={100}
            required
          />
          <Field label="Email" type="email" value={user.email} readOnly />
          <Field
            label="Phone number"
            name="phone"
            type="tel"
            pattern={phonePattern}
            defaultValue={user.phone}
            maxLength={20}
            required
          />
          <button className="button dark">Save profile</button>
        </AsyncForm>
      </div>
    )
  return (
    <div className="auth-wrap">
      <div className="auth-intro">
        <p className="eyebrow">WELCOME TO YOUR SWEET SPACE</p>
        <h2>
          Your celebrations,
          <br />
          all in one place.
        </h2>
        <p>Keep your quotes, orders and collection details together.</p>
        <img
          src={assetUrl('/images/cupcakes.jpg')}
          alt="Cupcakes with piped frosting"
        />
      </div>
      <AsyncForm
        className="auth-card form"
        key={mode}
        onSubmit={async (f) => {
          if (mode === 'register' && f.password !== f.confirmPassword)
            throw new Error('Passwords must match.')
          await login(
            { ...f, email: f.email.trim().toLowerCase() },
            mode === 'register',
          )
          const linked = await onSignedIn?.()
          notify(
            [
              mode === 'register'
                ? 'Your account has been created.'
                : 'Welcome back.',
              linked,
            ]
              .filter(Boolean)
              .join(' '),
          )
          go(pending || 'tracking')
        }}
      >
        <p className="eyebrow">K SWEET KREATIONS CO</p>
        <h2>{mode === 'register' ? 'Create your account' : 'Welcome back'}</h2>
        {mode === 'register' && (
          <>
            <Field
              label="Full name"
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
            />
            <Field
              label="Phone number"
              name="phone"
              type="tel"
              autoComplete="tel"
              pattern={phonePattern}
              maxLength={20}
              required
            />
          </>
        )}
        <Field
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={150}
          required
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={
            mode === 'register' ? 'new-password' : 'current-password'
          }
          minLength={8}
          maxLength={128}
          required
        />
        {mode === 'register' && (
          <Field
            label="Confirm password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        )}
        <button className="button dark">
          {mode === 'register' ? 'Create account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
        >
          {mode === 'register'
            ? 'Already have an account? Sign in'
            : 'New here? Create an account'}
        </button>
      </AsyncForm>
    </div>
  )
}

export function Field({ label, markRequired = false, ...props }) {
  const showRequired = !props.readOnly && (props.required || markRequired)
  if (props.type === 'password')
    return <PasswordField label={label} {...props} />
  return (
    <label className="field">
      <span>
        {label}
        {showRequired && (
          <span className="required-mark" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </span>
      <input
        aria-label={label}
        title={
          props.type === 'tel'
            ? 'Enter a phone number with at least 7 digits. Spaces, brackets, hyphens and a leading + are allowed.'
            : undefined
        }
        {...props}
      />
    </label>
  )
}
function PasswordField({ label, id, type: _type, ...props }) {
  const generatedId = useId()
  const inputId = id || generatedId
  const input = useRef(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const form = input.current?.form
    const hide = () => setVisible(false)
    form?.addEventListener('reset', hide)
    return () => form?.removeEventListener('reset', hide)
  }, [])
  return (
    <div className="field">
      <label htmlFor={inputId}>
        {label}
        {props.required && (
          <span className="required-mark" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <div className="password-input">
        <input
          {...props}
          id={inputId}
          aria-label={label}
          ref={input}
          type={visible ? 'text' : 'password'}
          data-password-field
        />
        <button
          className="password-toggle"
          type="button"
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-controls={inputId}
          aria-pressed={visible}
          disabled={props.disabled}
          onClick={() => setVisible((value) => !value)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
    </div>
  )
}
export function Error({ text }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null
}
export function CollectionFields({
  custom,
  blocked,
  date,
  setDate,
  time,
  setTime,
}) {
  return (
    <div className="form-row">
      <label className="field">
        <span>
          Preferred collection date
          <span className="required-mark" aria-hidden="true">
            {' '}
            *
          </span>
        </span>
        <input
          aria-label="Preferred collection date"
          type="date"
          min={addDays(today(), custom ? 7 : 1)}
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            setTime('')
          }}
          required
        />
        <small>
          {custom
            ? 'At least seven days ahead.'
            : 'From tomorrow; subject to bakery approval.'}{' '}
          No Sundays.{blocked.includes(date) && ' This date is blocked.'}
        </small>
      </label>
      <label className="field">
        <span>
          Collection time
          <span className="required-mark" aria-hidden="true">
            {' '}
            *
          </span>
        </span>
        <select
          aria-label="Collection time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          required
        >
          <option value="">Choose a 30-minute slot</option>
          {slots(date).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <small>Your time is provisional until approved.</small>
      </label>
    </div>
  )
}
export function Cart({ cart, setCart, store, go }) {
  const total = cartTotal(cart, store.products)
  return (
    <>
      <div className="page-heading">
        <h1>Your cart ({cart.reduce((n, i) => n + i.quantity, 0)})</h1>
        <button className="button outline" onClick={() => go('shop')}>
          ← Continue shopping
        </button>
      </div>
      {!cart.length ? (
        <Empty
          title="Your cart is waiting for something sweet"
          action={() => go('shop')}
          label="Explore our cakes"
        />
      ) : (
        <div className="checkout-layout">
          <div className="panel cart-items">
            {cart.map((item) => {
              const p = store.products.find((p) => p.id === item.id)
              const quantity = (amount) =>
                setCart((items) =>
                  items.map((i) =>
                    i.id === item.id
                      ? {
                          ...i,
                          quantity: Math.max(
                            1,
                            Math.min(20, i.quantity + amount),
                          ),
                        }
                      : i,
                  ),
                )
              return (
                <article className="cart-item" key={item.id}>
                  <img
                    src={assetUrl(p?.image || item.image)}
                    alt={p?.name || item.name}
                  />
                  <div>
                    <h3>{p?.name || item.name}</h3>
                    <p>{p?.description}</p>
                    <small>Size: {p?.size}</small>
                    {!p?.active && (
                      <p className="error">
                        Unavailable. Remove before checkout.
                      </p>
                    )}
                  </div>
                  <strong>{money(p?.price || 0)}</strong>
                  <div className="quantity">
                    <button
                      aria-label={`Decrease ${item.name}`}
                      onClick={() => quantity(-1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      disabled={item.quantity >= 20}
                      aria-label={`Increase ${item.name}`}
                      onClick={() => quantity(1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    className="remove"
                    aria-label={`Remove ${item.name}`}
                    onClick={() =>
                      setCart((items) => items.filter((i) => i.id !== item.id))
                    }
                  >
                    ×
                  </button>
                </article>
              )
            })}
          </div>
          <aside className="panel summary">
            <h2>Order summary</h2>
            <div>
              <span>Subtotal</span>
              <strong>{money(total)}</strong>
            </div>
            <div>
              <span>Collection</span>
              <strong>Free</strong>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <button
              className="button dark"
              disabled={cart.some(
                (i) => !store.products.find((p) => p.id === i.id)?.active,
              )}
              onClick={() => go('checkout')}
            >
              Proceed to checkout
            </button>
            <p>
              Collection only. Standard orders require full payment. No account
              needed.
            </p>
          </aside>
        </div>
      )}
    </>
  )
}
// Guests give an email address so the bakery can reach them; signed-in customers already have one.
function GuestDetails({ user, signIn, action, markRequired = false }) {
  if (user) return null
  return (
    <>
      <p className="guest-note">
        You are {action} as a guest, so no account is needed. You will get a
        guest access code to follow and pay for your order.{' '}
        <button type="button" className="text-button" onClick={signIn}>
          Have an account? Sign in
        </button>
      </p>
      <Field
        label="Email address"
        markRequired={markRequired}
        name="email"
        type="email"
        autoComplete="email"
        maxLength={150}
        required
      />
    </>
  )
}
export function Checkout({ cart, setCart, go, onPlaced, signIn }) {
  const { store, user, act, refresh } = useWebsite()
  const [submissionId] = useState(checkoutSubmission)
  const [date, setDate] = useState(''),
    [time, setTime] = useState('')
  const [review, setReview] = useState(null),
    [placing, setPlacing] = useState(false)
  const total = cartTotal(cart, store.products)
  if (user && user.role !== 'Customer')
    return <Empty title="Please use a customer account to place an order" />
  if (!cart.length)
    return (
      <Empty
        title="Your cart is empty"
        action={() => go('shop')}
        label="Find a treat"
      />
    )
  async function confirm() {
    const f = review.values
    if (!user && !f.email)
      throw new Error(
        'Edit your details and enter an email address before continuing.',
      )
    const problem = collectionError(f.date, f.time, false, store.blocked)
    if (problem) throw new Error(problem)
    setPlacing(true)
    try {
      const result = await act('orders', {
        submissionId,
        name: f.name.trim(),
        phone: f.phone.trim(),
        ...(user ? {} : { email: f.email.trim().toLowerCase() }),
        date: f.date,
        time: f.time,
        instructions: f.instructions,
        expectedTotal: Number(review.total.toFixed(2)),
        items: review.items.map((item) => ({
          id: item.id,
          quantity: item.quantity,
        })),
      })
      if (
        !Number.isInteger(result?.id) ||
        result.id <= 0 ||
        (!user && !result.trackingCode)
      )
        throw new Error(
          'The order response could not be confirmed. Your details are kept; retrying will not create another order.',
        )
      clearCheckoutSubmission()
      setCart([])
      if (result.trackingCode) onPlaced({ kind: 'order', ...result })
      else go(paymentPath(result.id))
    } catch (e) {
      if (e.status === 409) await refresh().catch(() => {})
      throw e
    } finally {
      setPlacing(false)
    }
  }
  return (
    <div className={review ? 'checkout-review-page' : 'checkout-layout'}>
      <div hidden={!!review}>
        <AsyncForm
          onSubmit={async (f) => {
            const problem = collectionError(date, time, false, store.blocked)
            if (problem) throw new Error(problem)
            setReview({
              values: { ...f, date, time },
              total,
              items: cart.map((item) => ({
                ...item,
                price: store.products.find((p) => p.id === item.id)?.price || 0,
              })),
            })
          }}
        >
          <ol className="checkout-steps" aria-label="Checkout steps">
            <li aria-current="step">1. Details</li>
            <li>2. Review</li>
            <li>3. Payment</li>
          </ol>
          <h2>Collection checkout</h2>
          <GuestDetails user={user} signIn={signIn} action="checking out" />
          <div className="form-row">
            <Field
              label="Full name"
              name="name"
              autoComplete="name"
              defaultValue={user?.name}
              minLength={2}
              maxLength={100}
              required
            />
            <Field
              label="Phone number"
              name="phone"
              type="tel"
              autoComplete="tel"
              pattern={phonePattern}
              defaultValue={user?.phone}
              maxLength={20}
              required
            />
          </div>
          <CollectionFields
            {...{ date, setDate, time, setTime }}
            blocked={store.blocked}
          />
          <label className="field">
            <span>Special instructions or cake message (optional)</span>
            <textarea name="instructions" rows="3" maxLength={1000} />
          </label>
          <p className="soft-note">
            Review your details and full total before continuing to secure
            payment. Your collection time is confirmed separately by the bakery.
          </p>
          <PolicyLinks />
          <button className="button dark">Review order · {money(total)}</button>
        </AsyncForm>
      </div>
      <aside className="panel summary" hidden={!!review}>
        <h2>Your sweet selection</h2>
        {cart.map((item) => (
          <div key={item.id}>
            <span>
              {item.name} × {item.quantity}
            </span>
            <strong>
              {money(
                (store.products.find((p) => p.id === item.id)?.price || 0) *
                  item.quantity,
              )}
            </strong>
          </div>
        ))}
        <div className="summary-total">
          <span>Total</span>
          <strong>{money(total)}</strong>
        </div>
        <p>
          Collection only. Prices are checked again when your order is saved.
        </p>
      </aside>
      {review && (
        <CheckoutReview
          review={review}
          email={user?.email}
          onEdit={() => setReview(null)}
          onConfirm={confirm}
          busy={placing}
        />
      )}
    </div>
  )
}
export function Builder({
  go,
  notify,
  onPlaced,
  signIn,
  inspiration,
  onClearInspiration,
}) {
  const { store, user, act } = useWebsite()
  const [submissionId] = useState(() => crypto.randomUUID())
  const [date, setDate] = useState(''),
    [time, setTime] = useState('')
  if (!store.cakeMenu)
    return (
      <Empty title="Cake menu unavailable. Please refresh and try again." />
    )
  if (user && user.role !== 'Customer')
    return <Empty title="Please use a customer account to request a cake" />
  return (
    <div className="checkout-layout">
      <AsyncForm
        onSubmit={async (f, form) => {
          const problem = collectionError(date, time, true, store.blocked)
          if (problem) throw new Error(problem)
          const data = new FormData(form)
          data.set('submissionId', submissionId)
          if (inspiration) data.set('inspirationId', inspiration.id)
          data.set('date', date)
          data.set('time', time)
          const image = data.get('file')
          if (image?.size) {
            const error = validateImage(image)
            if (error) throw new Error(error)
          } else data.delete('file')
          if (user) data.delete('email')
          else data.set('email', String(data.get('email')).trim().toLowerCase())
          const result = await act('requests', data)
          if (result?.trackingCode) {
            onPlaced({ kind: 'request', ...result })
            return
          }
          notify('Your cake request has been sent to the bakery.')
          go('tracking')
        }}
      >
        <h2>Tell us about your cake</h2>
        <p className="muted">
          Fields marked with an asterisk (*) are required before you can request
          a quote.
        </p>
        {inspiration && (
          <div className="soft-note">
            <img
              className="inspiration-preview"
              src={assetUrl(inspiration.images[0])}
              alt={inspiration.title}
            />
            <strong>Inspired by {inspiration.title}</strong>
            <p>
              Previously ordered for {money(inspiration.pricePaid)}. Your
              changes will receive a new quotation.
            </p>
            <button
              type="button"
              className="text-button"
              onClick={onClearInspiration}
            >
              Start without this inspiration
            </button>
          </div>
        )}
        <GuestDetails
          user={user}
          signIn={signIn}
          action="requesting a quote"
          markRequired
        />
        <div className="form-row">
          <Field
            label="Full name"
            name="name"
            autoComplete="name"
            defaultValue={user?.name}
            required
            minLength={2}
            maxLength={100}
            markRequired
          />
          <Field
            label="Phone number"
            name="phone"
            type="tel"
            autoComplete="tel"
            pattern={phonePattern}
            defaultValue={user?.phone}
            required
            maxLength={20}
            markRequired
          />
        </div>
        <CakeChoices menu={store.cakeMenu} inspiration={inspiration} />
        <CollectionFields
          custom
          {...{ date, setDate, time, setTime }}
          blocked={store.blocked}
        />
        <Field
          label="Inspiration image (JPG/PNG/WebP, up to 2 MB)"
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={!inspiration}
          markRequired
        />
        {inspiration && (
          <p className="muted">
            The selected cake photo above is your inspiration image. Upload a
            new image if you would like to replace it.
          </p>
        )}
        <label className="field">
          <span>
            Design, cake message and special instructions{' '}
            <span className="required-mark" aria-hidden="true">
              *
            </span>
          </span>
          <textarea
            name="comments"
            aria-label="Design, cake message and special instructions"
            rows="4"
            required
            aria-describedby="cake-design-disclaimer"
            maxLength={inspiration ? 700 : 1000}
            defaultValue={inspiration?.description?.slice(0, 700) || ''}
          />
        </label>
        <p id="cake-design-disclaimer" className="soft-note">
          Inspiration images and design ideas are a guide only. Every cake is
          handmade, so we cannot promise an exact replica. Colours, decorations
          and the final design may vary. We will discuss your requirements when
          preparing your quote.
        </p>
        <PolicyLinks custom />
        <button className="button dark">Send cake request</button>
      </AsyncForm>
      <aside className="panel">
        <h2>Made for your celebration</h2>
        <p>
          The bakery reviews your design and collection time before preparing a
          personal quotation. Quotes are valid for three days.
        </p>
        <p>
          A verified 50% deposit confirms your booking once collection is
          approved. The remaining balance is due one day before collection.
        </p>
      </aside>
    </div>
  )
}
export function Orders({ notify, go }) {
  const { store, user, act, refresh } = useWebsite()
  const [query, setQuery] = useState('')
  const orders = store.orders.filter((o) =>
    `${o.reference} ${o.id}`.toLowerCase().includes(query.toLowerCase()),
  )
  if (user.role !== 'Customer')
    return <Empty title="Your orders are available in the bakery workspace" />
  return (
    <>
      <div className="page-heading">
        <h1>Your sweet journey</h1>
        <label className="search-box">
          <input
            aria-label="Find an order reference"
            placeholder="Find an order reference"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Action className="button outline" onClick={refresh}>
          Refresh orders
        </Action>
      </div>
      <QuoteList
        requests={store.requests}
        go={go}
        respond={(id, status) => act(`requests/${id}/respond`, { status })}
        notify={notify}
      />
      {!orders.length && (
        <Empty
          title="No matching orders yet"
          text="Your orders will appear here once you place one."
        />
      )}
      {orders.map((o) => (
        <OrderCard
          key={o.id}
          order={o}
          notify={notify}
          cancel={(id) => act(`orders/${id}/cancel`)}
          refreshPayment={refresh}
        />
      ))}
    </>
  )
}
// Shared by signed-in customers and guests; respond decides which API answers the quote.
function QuoteList({ requests, respond, notify, go, trackingCode }) {
  if (!requests.length) return null
  return (
    <section className="panel quotes-list">
      <h2>Your custom quotes</h2>
      {requests.map((q) => (
        <article className="quote-row" key={q.id}>
          <div>
            <strong>{q.reference || `Request ${q.id}`}</strong>
            <p>{[q.size, q.flavour, q.filling].filter(Boolean).join(' · ')}</p>
            <small>
              {q.date} at {q.time}
            </small>
          </div>
          <Badge text={q.status} />
          {q.amount != null && <strong>{money(q.amount)}</strong>}
          {q.notes && <p>{q.notes}</p>}
          {q.status === 'Quoted' && !quoteExpired(q) && (
            <div>
              <p>Valid until {formatTime(q.expiresAt)}</p>
              <Action
                className="button dark"
                onClick={async () => {
                  await respond(q.id, 'Accepted')
                  notify('Quote accepted. Your order is saved.')
                  try {
                    const result = await api(`/stitch/requests/${q.id}/order`, {
                      headers: trackingCode
                        ? { 'X-Tracking-Code': trackingCode }
                        : {},
                    })
                    go(paymentPath(result.orderId, trackingCode))
                  } catch {
                    notify(
                      'Your quote was accepted. Open your saved order to pay the deposit.',
                    )
                  }
                }}
              >
                Accept quote & pay deposit
              </Action>
              <Action
                className="text-button"
                onClick={() => respond(q.id, 'Declined')}
              >
                Decline
              </Action>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
function OrderCard({ order: o, notify, cancel, refreshPayment, trackingCode }) {
  const stages = [
    'Confirmed',
    'In progress',
    'Ready for collection',
    'Collected',
  ]
  return (
    <article className="panel order-card">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{o.type.toUpperCase()} ORDER</p>
          <h2>{o.reference}</h2>
          {o.requestId && (
            <p className="muted">
              From quote request REQ-{String(o.requestId).padStart(6, '0')}
            </p>
          )}
        </div>
        <Badge text={o.status} />
      </div>
      <div className="timeline">
        {stages.map((s, i) => (
          <div className={stages.indexOf(o.status) >= i ? 'done' : ''} key={s}>
            <span>{i + 1}</span>
            <strong>{s}</strong>
          </div>
        ))}
      </div>
      <div className="order-details">
        <div>
          <h3>Your selection</h3>
          {o.items.map((item, i) => (
            <div className="order-product" key={i}>
              <img src={assetUrl(item.image)} alt={item.name} />
              <div>
                <strong>{item.name}</strong>
                <p>
                  {item.size} · Qty {item.quantity}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div>
          <h3>Collection information</h3>
          <p>
            Lenasia South, Migson Manor
            <br />
            {o.date} · {o.time}
          </p>
          <p>
            {o.slotApproved
              ? 'Collection time approved'
              : 'Awaiting bakery approval'}
          </p>
        </div>
        <div>
          <h3>Payment</h3>
          <Badge text={paymentState(o)} />
          <p>
            Total: {money(o.total)}
            <br />
            Paid: {money(o.paid)}
            <br />
            Outstanding: {money(outstandingAmount(o))}
          </p>
          {o.type === 'Custom' && o.paid < o.total && (
            <small>
              Balance due {addDays(o.date, -1)}. Initial deposit:{' '}
              {money(depositAmount(o.total))}.
            </small>
          )}
        </div>
      </div>
      {o.paid < o.total && !['Cancelled', 'Collected'].includes(o.status) && (
        <StitchPayment
          key={`${o.stitch?.id || 'new'}-${o.stitch?.state || 'new'}`}
          order={o}
          trackingCode={trackingCode}
          refresh={refreshPayment}
        />
      )}
      {!!o.payments.length && (
        <div>
          <h3>Payment history</h3>
          {o.payments.map((p) => (
            <p key={p.id}>
              {money(p.amount)} · {p.reference} · <Badge text={p.status} />
            </p>
          ))}
        </div>
      )}
      {!['Collected', 'Cancelled'].includes(o.status) && (
        <Action
          className="text-button"
          disabled={o.cancelRequested}
          onClick={async () => {
            await cancel(o.id)
            notify('Cancellation requested. Admin will review it.')
          }}
        >
          {o.cancelRequested
            ? 'Cancellation requested'
            : 'Request cancellation'}
        </Action>
      )}
      <details className="history">
        <summary>Order history</summary>
        {o.history.map((h, i) => (
          <p key={i}>
            {h.status} · {formatTime(h.at)}
          </p>
        ))}
      </details>
    </article>
  )
}
// Guest order tracking. The guest access code opens one guest order or quote request (an accepted quote
// keeps its request's code). Arriving at #track/CODE loads it straight away, so the private link
// shown after checkout survives a page reload.
export function Track({
  initialCode = '',
  placed,
  go,
  notify,
  signIn,
  linkLater,
}) {
  const { user, track, guestAct, claim } = useWebsite()
  const [code, setCode] = useState('')
  const [records, setRecords] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(!!initialCode)
  useEffect(() => {
    if (!initialCode) return
    // Track is keyed by its code, so this runs once per code and loading starts true.
    let active = true
    track(initialCode)
      .then(
        (result) => {
          if (!active) return
          setCode(initialCode)
          setRecords(result)
          setLoadError('')
        },
        (e) => active && setLoadError(e.message),
      )
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [initialCode, track])
  async function open(value, reference) {
    const result = await track(value, reference)
    setCode(value)
    setRecords(result)
    setLoadError('')
  }
  // A failed reload after a successful change must not look like the change failed.
  async function reload() {
    try {
      await open(code)
    } catch (e) {
      setLoadError(
        `Your change was saved, but the order could not be reloaded. ${e.message}`,
      )
    }
  }
  async function guest(path, body) {
    await guestAct(code, path, body)
    await reload()
  }
  const all = records ? [...records.orders, ...records.requests] : []
  const linked = all.length > 0 && all.every((r) => !r.guest)
  if (loading)
    return (
      <p className="service-banner" role="status">
        Finding your order…
      </p>
    )
  if (!records)
    return (
      <div className="checkout-layout">
        <AsyncForm onSubmit={(f) => open(f.code.trim(), f.reference.trim())}>
          <p className="eyebrow">TRACK YOUR ORDER</p>
          <h1>Find your order</h1>
          <p className="muted">
            Enter the reference and guest access code from your email or
            checkout confirmation when you placed your order or requested a
            quote. No account needed.
          </p>
          <Field
            label="Order or request reference"
            name="reference"
            placeholder="KSK-000123 or REQ-000045"
            autoComplete="off"
            maxLength={30}
            pattern="(?:[Kk][Ss][Kk]|[Rr][Ee][Qq])-[0-9]+"
            title="Enter your KSK order reference or REQ quote request reference."
            required
          />
          <Field
            label="Guest access code"
            name="code"
            placeholder="XXXX-XXXX-XXXX"
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            pattern={String.raw`(?:[A-Za-z0-9]{4}[\- ]?){2}[A-Za-z0-9]{4}`}
            title="Enter your 12-character guest access code, for example XXXX-XXXX-XXXX."
            required
          />
          {loadError && <Error text={loadError} />}
          <button className="button dark">Track order</button>
        </AsyncForm>
        <aside>
          <RecentPayments go={go} />
          <GuestRecovery />
          <section className="panel">
            <h2>Ordered with an account?</h2>
            <p>Sign in to see every order and quote in one place.</p>
            {user ? (
              <button className="button outline" onClick={() => go('tracking')}>
                Go to my orders
              </button>
            ) : (
              <button className="button outline" onClick={signIn}>
                Sign in
              </button>
            )}
          </section>
        </aside>
      </div>
    )
  const privateLink = code.startsWith('link.')
  const shown = privateLink ? 'Private email link' : code.toUpperCase()
  return (
    <>
      <section className="panel tracking-card">
        {placed && (
          <>
            <p className="eyebrow">
              {placed.kind === 'order' ? 'ORDER PLACED' : 'REQUEST SENT'}
            </p>
            <h1>
              {placed.kind === 'order'
                ? `Thank you! Order ${placed.reference} is in.`
                : 'Thank you! Your cake request is with the bakery.'}
            </h1>
            <p>
              {placed.kind === 'order'
                ? 'Your order is saved. Continue to secure payment below; an unsuccessful payment will not create another order.'
                : 'The bakery will review your design and prepare a personal quote, valid for three days. Come back with your guest access code to accept it and pay your deposit.'}
            </p>
          </>
        )}
        <div className="tracking-code">
          <span>
            {privateLink
              ? 'Your private order access'
              : 'Your guest access code'}
          </span>
          <strong>{shown}</strong>
          <small>
            {privateLink
              ? 'This link expires after 14 days. Keep it private. Request a new link from Track an order if it expires.'
              : 'Save your reference and guest access code, or bookmark this private page. Keep them private: they provide access to your order.'}
          </small>
        </div>
        {!user && (
          <div className="account-offer">
            <div>
              <strong>Want all your orders in one place?</strong>
              <p>
                Create a free account or sign in, and we will add this to it.
              </p>
            </div>
            <button className="button outline" onClick={() => linkLater(code)}>
              Create an account
            </button>
          </div>
        )}
        {user?.role === 'Customer' &&
          (linked ? (
            <p className="muted">This is saved in your account.</p>
          ) : (
            <div className="account-offer">
              <div>
                <strong>Add this to your account</strong>
                <p>Keep it with your other orders and quotes.</p>
              </div>
              <Action
                className="button outline"
                onClick={async () => {
                  await claim(code)
                  notify('Added to your account.')
                  go('tracking')
                }}
              >
                Add to my account
              </Action>
            </div>
          ))}
      </section>
      {loadError && <Error text={loadError} />}
      <QuoteList
        requests={records.requests}
        go={go}
        trackingCode={code}
        respond={(id, status) => guest(`requests/${id}/respond`, { status })}
        notify={notify}
      />
      {records.orders.map((o) => (
        <OrderCard
          key={o.id}
          order={o}
          notify={notify}
          cancel={(id) => guest(`orders/${id}/cancel`)}
          refreshPayment={reload}
          trackingCode={code}
        />
      ))}
      <div className="tracking-actions">
        <Action className="button outline" onClick={reload}>
          Refresh
        </Action>
        <button
          className="text-button"
          onClick={() => {
            setRecords(null)
            setCode('')
            go('track')
          }}
        >
          Track a different order
        </button>
      </div>
    </>
  )
}
export function Badge({ text }) {
  return (
    <span
      className={`badge ${['Collected', 'Fully paid', 'Accepted', 'Verified'].includes(text) ? 'success' : ''}`}
    >
      {text}
    </span>
  )
}
export function Empty({ title, text, action, label }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      {action && (
        <button className="button dark" onClick={action}>
          {label}
        </button>
      )}
    </div>
  )
}
export function Contact({ notify }) {
  const { user, act } = useWebsite()
  const [sent, setSent] = useState(false)
  return (
    <>
      <h1>Let’s talk something sweet</h1>
      <p>A question, an idea or a celebration to plan? We’re here to help.</p>
      <div className="checkout-layout">
        {sent ? (
          <Empty
            title="Your enquiry has been sent"
            text="The bakery team will review your message."
          />
        ) : (
          <AsyncForm
            onSubmit={async (f) => {
              await act('enquiries', f)
              setSent(true)
              notify('Your enquiry has been sent.')
            }}
          >
            <h2>Send an enquiry</h2>
            <Field
              label="Your name"
              name="name"
              defaultValue={user?.name}
              required
              maxLength={100}
            />
            <Field
              label="Email address"
              name="email"
              type="email"
              defaultValue={user?.email}
              required
              maxLength={150}
            />
            <Field label="Subject" name="subject" required maxLength={200} />
            <label className="field">
              <span>Your message</span>
              <textarea
                name="message"
                rows="5"
                required
                minLength={10}
                maxLength={2000}
              />
            </label>
            <button className="button dark">Send enquiry</button>
          </AsyncForm>
        )}
        <aside className="panel">
          <h2>Find us in Lenasia South</h2>
          <p>
            Migson Manor, Lenasia South
            <br />
            Collection only.
          </p>
          <h3>Opening hours</h3>
          <p>
            Monday–Friday · 09:00–17:00
            <br />
            Saturday · 09:00–15:00
            <br />
            Closed Sundays
          </p>
          <h3>Follow our latest creations</h3>
          <SocialLinks />
        </aside>
      </div>
    </>
  )
}
