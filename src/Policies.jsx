import { Logo } from './Branding'
import { orderingInformation, orderingPolicies } from './policyContent'

export function PolicyLinks({ custom = false }) {
  return (
    <p className="policy-note">
      Please read our{' '}
      <a href="#policies" target="_blank" rel="noopener noreferrer">
        ordering policies & terms and conditions
      </a>
      {custom && (
        <>
          {' '}
          and{' '}
          <a
            href="#ordering-information"
            target="_blank"
            rel="noopener noreferrer"
          >
            custom cake ordering information
          </a>
        </>
      )}{' '}
      before {custom ? 'requesting your cake' : 'placing your order'}. Links
      open in a new tab so your form stays here.
    </p>
  )
}

export default function Policies({ custom = false }) {
  const sections = custom ? orderingInformation : orderingPolicies
  const title = custom
    ? 'Custom Cakes — Ordering Information'
    : 'Ordering Policies & Terms and Conditions'
  const prefix = custom ? 'ordering' : 'policy'
  function jump(index) {
    const heading = document.getElementById(`${prefix}-${index + 1}`)
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start' })
  }
  return (
    <article className="policies-page">
      <header className="policy-heading">
        <Logo />
        <div>
          <p className="eyebrow">K SWEET KREATIONS CO.</p>
          <h1>{title}</h1>
        </div>
      </header>
      {!custom && (
        <p className="policy-intro">
          Please read the following policies carefully before placing an order.
          By confirming an order, you acknowledge these terms and agree to
          follow the ordering process outlined below.
        </p>
      )}
      <div className="policy-page-links">
        <a href={custom ? '#policies' : '#ordering-information'}>
          {custom
            ? 'Read ordering policies & terms and conditions'
            : 'Read custom cake ordering information'}{' '}
          <span aria-hidden="true">→</span>
        </a>
        <a href="#contact">Questions? Contact the bakery</a>
      </div>
      <div className="policy-layout">
        <nav className="policy-contents panel" aria-label="On this policy page">
          <h2>On this page</h2>
          <ol>
            {sections.map(([heading], index) => (
              <li key={heading}>
                <button type="button" onClick={() => jump(index)}>
                  {heading}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="policy-sections">
          {sections.map(([heading, paragraphs], index) => (
            <section
              className="panel policy-section"
              key={heading}
              aria-labelledby={`${prefix}-${index + 1}`}
            >
              <h2 id={`${prefix}-${index + 1}`} tabIndex={-1}>
                {index + 1}. {heading}
              </h2>
              <ul>
                {paragraphs.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </section>
          ))}
          {!custom && (
            <p className="soft-note">
              Thank you for choosing K Sweet Kreations Co. We appreciate your
              support and look forward to creating something special for your
              occasion.
            </p>
          )}
        </div>
      </div>
    </article>
  )
}
