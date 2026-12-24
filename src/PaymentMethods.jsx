import { assetUrl } from './assets'

const options = {
  CARD: {
    name: 'Debit or credit card',
    icons: ['visa', 'mastercard'],
    note: 'Visa and Mastercard. Enter card details securely on Stitch.',
  },
  APPLE_PAY: {
    name: 'Apple Pay',
    icons: ['applepay'],
    note: 'Requires a supported Apple device, browser and wallet. Card fallback is available on Stitch.',
  },
  GOOGLE_PAY: {
    name: 'Google Pay',
    icons: ['googlepay'],
    note: 'Requires a supported browser and Google Wallet setup. Card fallback is available on Stitch.',
  },
}
export function PaymentMethodPicker({
  methods = ['CARD'],
  value,
  onChange,
  locked = false,
}) {
  return (
    <fieldset className="payment-methods no-print" disabled={locked}>
      <legend>Choose how to pay</legend>
      <p>
        Your payment details stay with Stitch. Wallet availability is confirmed
        on its secure payment page.
      </p>
      {methods
        .filter((method) => options[method])
        .map((method) => {
          const option = options[method]
          return (
            <label
              className={`payment-method${value === method ? ' selected' : ''}`}
              key={method}
            >
              <input
                type="radio"
                name="paymentMethod"
                value={method}
                checked={value === method}
                onChange={() => onChange(method)}
              />
              <span className="payment-method-copy">
                <strong>{option.name}</strong>
                <small>{option.note}</small>
              </span>
              <span className="payment-brand-icons" aria-hidden="true">
                {option.icons.map((icon) => (
                  <img
                    key={icon}
                    src={assetUrl(`/images/payments/${icon}.svg`)}
                    alt=""
                    width="60"
                    height="30"
                  />
                ))}
              </span>
            </label>
          )
        })}
      {locked && (
        <p className="muted">
          A checkout is already open. Check its status or cancel it before
          choosing a different option.
        </p>
      )}
    </fieldset>
  )
}
