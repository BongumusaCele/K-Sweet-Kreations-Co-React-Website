import { money } from './data'
import { depositAmount } from './rules'
import { paymentPath } from './paymentClient'

export default function StitchPayment({ order, trackingCode }) {
  const pending = ['Creating', 'Pending', 'Uncertain'].includes(
    order.stitch?.state,
  )
  const due =
    order.type === 'Custom' && order.paid === 0
      ? depositAmount(order.total)
      : order.total - order.paid
  return (
    <section className="soft-note" aria-label="Order payment">
      <h3>{pending ? 'Payment not confirmed yet' : 'Complete your payment'}</h3>
      <p>
        Your order is saved.{' '}
        {order.type === 'Custom' && order.paid === 0 ? 'Deposit' : 'Amount due'}
        : <strong>{money(due)}</strong>.
      </p>
      <a
        className="button dark"
        href={`#${paymentPath(order.id, trackingCode, pending ? 'return' : 'start')}`}
      >
        {pending
          ? 'Continue payment'
          : order.paid > 0
            ? 'Pay remaining balance'
            : 'Pay now'}
      </a>
      <p>
        Payment is confirmed securely by Stitch. An unsuccessful payment does
        not cancel your order.
      </p>
    </section>
  )
}
