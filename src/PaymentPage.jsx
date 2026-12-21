import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Action } from './Forms'
import { assetUrl } from './assets'
import { Logo } from './Branding'
import { money } from './data'
import { depositAmount } from './rules'
import { gateway, openCheckout, rememberPaymentOrder } from './paymentClient'

const active = (state) => ['Creating', 'Pending', 'Uncertain'].includes(state)

export default function PaymentPage({ orderId, trackingCode, mode, go }) {
  const [order, setOrder] = useState(null)
  const [checkout, setCheckout] = useState(null)
  const [availability, setAvailability] = useState(null)
  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const lock = useRef(false)

  useEffect(() => {
    let stopped = false
    const load = async () => {
      try {
        const [saved, configured] = await Promise.all([
          gateway(orderId, '', trackingCode, 'GET'),
          api('/stitch/availability', { quietUnauthorized: true }).catch(
            () => ({ enabled: false, testMode: false }),
          ),
        ])
        if (stopped) return
        setOrder(saved)
        setCheckout(saved.stitch)
        setAvailability(configured)
        rememberPaymentOrder(orderId)
        const alreadyOpened = history.state?.paymentOpened === location.hash
        if (
          saved.paid >= saved.total ||
          ['Cancelled', 'Collected'].includes(saved.status)
        ) {
          setPhase('ready')
          return
        }
        if (mode === 'start' && !alreadyOpened && configured.enabled) {
          // A browser Back/reload must not immediately bounce back into checkout.
          history.replaceState(
            { ...history.state, paymentOpened: location.hash },
            '',
          )
          setPhase('redirecting')
          const result = active(saved.stitch?.state)
            ? await gateway(orderId, 'check', trackingCode)
            : null
          if (stopped) return
          if (result?.state === 'Completed') {
            setCheckout(result)
            setOrder(await gateway(orderId, '', trackingCode, 'GET'))
            setPhase('ready')
            return
          }
          const prepared = result?.checkoutUrl
            ? result
            : await gateway(orderId, 'checkout', trackingCode)
          if (stopped) return
          setCheckout(prepared)
          if (prepared.checkoutUrl) {
            openCheckout(prepared)
            return
          }
          setMessage(
            'Your order is saved. We are checking whether your payment checkout is ready.',
          )
        } else if (saved.stitch && configured.enabled) {
          try {
            const result = await gateway(orderId, 'check', trackingCode)
            if (stopped) return
            setCheckout(result)
            setOrder(await gateway(orderId, '', trackingCode, 'GET'))
          } catch (e) {
            if (!stopped) setError(e.message)
          }
        }
        if (!stopped) setPhase('ready')
      } catch (e) {
        if (!stopped) {
          setError(e.message)
          setPhase('ready')
        }
      }
    }
    load()
    return () => {
      stopped = true
    }
  }, [orderId, trackingCode, mode])

  useEffect(() => {
    const restored = (event) => {
      if (event.persisted) setPhase('ready')
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  async function reload() {
    const saved = await gateway(orderId, '', trackingCode, 'GET')
    setOrder(saved)
    setCheckout(saved.stitch)
    return saved
  }
  async function check() {
    if (lock.current || !availability?.enabled) return
    lock.current = true
    try {
      setError('')
      const result = await gateway(orderId, 'check', trackingCode)
      setCheckout(result)
      await reload()
      setMessage(
        result.state === 'Completed'
          ? 'Your payment has been confirmed.'
          : result.state === 'Cancelled'
            ? 'Checkout was cancelled. Your order is saved and you can pay when ready.'
            : result.state === 'Expired'
              ? 'The checkout expired. Your order is saved; choose Pay now to try again.'
              : 'Payment is not confirmed yet. If your bank shows a payment, wait for confirmation before trying again.',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      lock.current = false
    }
  }
  useEffect(() => {
    if (
      !availability?.enabled ||
      !active(checkout?.state) ||
      phase === 'redirecting'
    )
      return
    let running = false
    let stopped = false
    let attempts = 0
    const update = async () => {
      if (running || document.visibilityState !== 'visible' || attempts++ >= 12)
        return
      running = true
      try {
        const result = await gateway(orderId, 'check', trackingCode)
        const saved = await gateway(orderId, '', trackingCode, 'GET')
        if (!stopped) {
          setCheckout(result)
          setOrder(saved)
          setError('')
        }
      } catch (e) {
        if (!stopped) setError(e.message)
      } finally {
        running = false
      }
    }
    const timer = setInterval(update, 7500)
    const focus = () => {
      attempts = 0
      update()
    }
    window.addEventListener('focus', focus)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('focus', focus)
    }
  }, [availability?.enabled, checkout?.state, phase, orderId, trackingCode])

  async function pay() {
    if (lock.current) return
    lock.current = true
    setError('')
    setMessage('')
    setPhase('redirecting')
    try {
      let current = checkout
      if (active(current?.state)) {
        current = await gateway(orderId, 'check', trackingCode)
        if (current.state === 'Completed') {
          await reload()
          setPhase('ready')
          return
        }
      }
      const result =
        current?.checkoutUrl && current.state === 'Pending'
          ? current
          : await gateway(orderId, 'checkout', trackingCode)
      setCheckout(result)
      rememberPaymentOrder(orderId)
      history.replaceState(
        { ...history.state, paymentOpened: location.hash },
        '',
      )
      if (result.checkoutUrl) {
        openCheckout(result)
        return
      }
      setMessage(
        'Your order is saved. Checkout is still being prepared; check its status before trying again.',
      )
      setPhase('ready')
    } catch (e) {
      setError(e.message)
      setPhase('ready')
      await reload().catch(() => {})
    } finally {
      lock.current = false
    }
  }
  async function cancelCheckout() {
    const result = await gateway(orderId, 'cancel', trackingCode)
    setCheckout(result)
    await reload()
    setMessage(
      result.state === 'Completed'
        ? 'Your payment was confirmed before cancellation.'
        : 'Checkout cancelled. Your order is still saved and unpaid.',
    )
  }
  if (phase === 'loading') return <p role="status">Loading your saved order…</p>
  if (!order)
    return (
      <section className="panel">
        <h1>Find your order</h1>
        <p role="alert">{error || 'Your order could not be loaded.'}</p>
        <button
          className="button dark"
          onClick={() => go(trackingCode ? 'track' : 'account')}
        >
          Find my order
        </button>
      </section>
    )
  const received =
    order.status !== 'Cancelled' &&
    (checkout?.state === 'Completed' || order.paid >= order.total)
  const closed = ['Cancelled', 'Collected'].includes(order.status)
  const amount = active(checkout?.state)
    ? checkout.amount
    : order.type === 'Custom' && order.paid === 0
      ? depositAmount(order.total)
      : order.total - order.paid
  const orderPath = trackingCode
    ? `track/${encodeURIComponent(trackingCode)}`
    : 'tracking'
  return (
    <div className="checkout-layout payment-page">
      <section className="panel payment-status">
        <p className="eyebrow">
          {received ? 'PAYMENT CONFIRMATION' : 'SECURE CHECKOUT'}
        </p>
        <h1>
          {received
            ? 'Payment received'
            : closed
              ? 'Your order'
              : phase === 'redirecting'
                ? 'Taking you to secure payment…'
                : 'Your order is saved'}
        </h1>
        <p className="payment-reference">
          Order <strong>{order.reference}</strong>
        </p>
        {phase === 'redirecting' && (
          <p role="status">Opening secure payment…</p>
        )}
        {availability?.testMode && (
          <p className="soft-note">
            Test checkout — no real money is charged. Use Stitch test card
            details.
          </p>
        )}
        {received ? (
          <>
            <p>
              {order.status === 'Confirmed'
                ? 'Your booking is confirmed. The bakery will prepare your order for your approved collection time.'
                : order.status === 'Collected'
                  ? 'Your order has been collected.'
                  : 'Thank you. Your payment is confirmed; the bakery still needs to approve your collection time.'}
            </p>
            {order.type === 'Custom' && order.paid < order.total && (
              <p>
                Your deposit has been received. The remaining balance is{' '}
                {money(order.total - order.paid)} and is due one day before
                collection.
              </p>
            )}
            <div className="button-row no-print">
              <button className="button dark" onClick={() => go(orderPath)}>
                View order
              </button>
              <button className="button outline" onClick={() => window.print()}>
                Print receipt
              </button>
            </div>
            {order.paid < order.total && !closed && (
              <button className="text-button no-print" onClick={pay}>
                Pay remaining balance
              </button>
            )}
          </>
        ) : (
          <>
            <p>
              {closed
                ? order.status === 'Cancelled'
                  ? 'This order has been cancelled and cannot accept further payments. Contact the bakery about any payment already made.'
                  : 'This order has been collected.'
                : 'Your order is saved before payment starts. Closing checkout, a declined payment or a connection problem will not create another order.'}
            </p>
            {!closed && (
              <p>
                {order.type === 'Custom' && order.paid === 0
                  ? 'Deposit due'
                  : 'Amount due'}
                : <strong>{money(amount)}</strong>
              </p>
            )}
            {!closed && !availability?.enabled && (
              <p role="alert">
                Online payments are temporarily unavailable. Your order is
                saved. Please try again later or contact the bakery with your
                order reference.
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error} Your order is still saved.
              </p>
            )}
            {message && <p role="status">{message}</p>}
            {!closed && availability?.enabled && (
              <div className="button-row no-print">
                <Action
                  className="button dark"
                  disabled={
                    phase === 'redirecting' ||
                    ['Creating', 'Uncertain'].includes(checkout?.state)
                  }
                  onClick={pay}
                >
                  {active(checkout?.state) ? 'Continue payment' : 'Pay now'}
                </Action>
                {checkout && (
                  <Action className="button outline" onClick={check}>
                    Check payment status
                  </Action>
                )}
                {active(checkout?.state) && (
                  <Action className="text-button" onClick={cancelCheckout}>
                    Cancel checkout
                  </Action>
                )}
              </div>
            )}
            {phase === 'redirecting' && checkout?.checkoutUrl && (
              <a className="button dark no-print" href={checkout.checkoutUrl}>
                Continue to Stitch
              </a>
            )}
            <button
              className="text-button no-print"
              onClick={() => go(orderPath)}
            >
              View saved order
            </button>
          </>
        )}
        {trackingCode && (
          <div className="tracking-code">
            <span>Keep your private tracking code</span>
            <strong>{trackingCode}</strong>
            <a href={`#${orderPath}`}>Save this order link to return later</a>
          </div>
        )}
      </section>
      <aside className="panel summary payment-receipt">
        <Logo className="receipt-logo" />
        <h2>{received ? 'Your receipt' : 'Order summary'}</h2>
        {order.items.map((item, i) => (
          <div className="order-product" key={i}>
            <img src={assetUrl(item.image)} alt={item.name} />
            <span>
              {item.name} × {item.quantity}
              <small>{item.size}</small>
            </span>
            <strong>{money(item.price * item.quantity)}</strong>
          </div>
        ))}
        <div>
          <span>Order total</span>
          <strong>{money(order.total)}</strong>
        </div>
        <div>
          <span>Paid</span>
          <strong>{money(order.paid)}</strong>
        </div>
        <div>
          <span>Remaining balance</span>
          <strong>{money(order.total - order.paid)}</strong>
        </div>
        <h3>Collection</h3>
        <p>
          {order.date} at {order.time}
          <br />
          Lenasia South, Migson Manor
          <br />
          {order.slotApproved
            ? 'Collection time approved'
            : 'Awaiting bakery approval'}
        </p>
        {order.payments
          .filter((p) => p.status === 'Verified')
          .map((p) => (
            <p key={p.id}>
              Payment reference: {p.reference}
              <br />
              {money(p.amount)}
            </p>
          ))}
      </aside>
    </div>
  )
}

export function PaymentReturn({ go }) {
  const [choices, setChoices] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stopped = false
    let id
    try {
      id = sessionStorage.getItem('ksk-payment-order')
    } catch {
      /* Protected recovery cookies can identify recent orders. */
    }
    api(
      `/stitch/return-context${id && /^\d+$/.test(id) ? `?orderId=${id}` : ''}`,
    )
      .then((result) => {
        if (stopped) return
        if (result.choices.length === 1)
          location.hash = result.choices[0].paymentPath
        else setChoices(result.choices)
      })
      .catch((e) => {
        if (!stopped) setError(e.message)
      })
    return () => {
      stopped = true
    }
  }, [])
  return (
    <section className="panel">
      <h1>Checking your payment</h1>
      {choices === null && !error && (
        <p role="status">Finding your saved order…</p>
      )}
      {error && <p role="alert">{error}</p>}
      {choices?.map((choice) => (
        <button
          key={choice.orderId}
          className="button outline"
          onClick={() => go(choice.paymentPath)}
        >
          Check order {choice.reference}
        </button>
      ))}
      {(choices?.length === 0 || error) && (
        <>
          <p>
            Sign in to My orders or use your private tracking code. A return
            from checkout does not by itself confirm a payment.
          </p>
          <button className="button dark" onClick={() => go('tracking')}>
            Find my order
          </button>
        </>
      )}
    </section>
  )
}

export function RecentPayments({ go }) {
  const [choices, setChoices] = useState([])
  useEffect(() => {
    let stopped = false
    api('/stitch/return-context', { quietUnauthorized: true })
      .then((result) => {
        if (!stopped) setChoices(result.choices || [])
      })
      .catch(() => {})
    return () => {
      stopped = true
    }
  }, [])
  if (!choices.length) return null
  return (
    <section className="panel">
      <h2>Continue a recent order</h2>
      <p>Your saved orders are still available if payment was interrupted.</p>
      {choices.map((choice) => (
        <button
          key={choice.orderId}
          className="button outline"
          onClick={() => go(choice.paymentPath)}
        >
          Continue order {choice.reference}
        </button>
      ))}
    </section>
  )
}
