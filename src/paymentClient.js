import { api } from './api'

export const paymentPath = (id, code, mode = 'start') =>
  `pay/${id}/${code ? encodeURIComponent(code) : 'account'}/${mode}`

export function gateway(id, action, code, method = 'POST', body) {
  return api(`/stitch/orders/${id}${action ? `/${action}` : ''}`, {
    method,
    body,
    headers: code ? { 'X-Tracking-Code': code } : {},
  })
}

export function openCheckout(result) {
  const url = new URL(result.checkoutUrl)
  if (url.protocol !== 'https:' || url.hostname !== 'express.stitch.money')
    throw new Error('The payment service returned an invalid checkout address.')
  // Only a numeric order ID is kept per tab. Guest codes and customer details
  // remain out of browser storage; return access uses a protected HTTP-only cookie.
  window.location.assign(url.href)
}

export function rememberPaymentOrder(id) {
  try {
    sessionStorage.setItem('ksk-payment-order', String(id))
  } catch {
    /* Recovery cookie still works. */
  }
}

export function checkoutSubmission() {
  try {
    const saved = sessionStorage.getItem('ksk-checkout-submission')
    if (
      saved &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        saved,
      )
    )
      return saved
    const id = crypto.randomUUID()
    sessionStorage.setItem('ksk-checkout-submission', id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}
export function clearCheckoutSubmission() {
  try {
    sessionStorage.removeItem('ksk-checkout-submission')
  } catch {
    /* No sensitive data is stored. */
  }
}
