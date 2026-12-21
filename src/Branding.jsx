import { assetUrl } from './assets'

export function Logo({ className = '', decorative = false }) {
  return (
    <img
      className={`bakery-logo ${className}`.trim()}
      src={assetUrl('/images/ksweet-logo.jpeg')}
      alt={
        decorative
          ? ''
          : 'K Sweet Kreations Co. — custom cakes, cupcakes and desserts'
      }
      width="80"
      height="80"
      decoding="async"
    />
  )
}

const socials = [
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/ksweet_kreationsco/',
    handle: '@ksweet_kreationsco',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    name: 'TikTok',
    href: 'https://www.tiktok.com/@ksweetkreationsco',
    handle: '@ksweetkreationsco',
    icon: (
      <path d="M14 3v12a4 4 0 1 1-4-4h1M14 3c.5 3 2.5 5 6 5V5c-2-.3-3-1-3-2h-3Z" />
    ),
  },
  {
    name: 'WhatsApp',
    href: 'https://wa.me/27697169617',
    handle: '+27 69 716 9617',
    icon: (
      <>
        <path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.7a8.5 8.5 0 1 1 16.3-3.8Z" />
        <path d="M8 7.5c-.8 1-.4 2.8 1.5 4.7s3.7 2.3 4.7 1.5l1-1-2-1-1 1c-1.3-.6-2.3-1.6-2.9-2.9l1-1-1-2-1.3.7Z" />
      </>
    ),
  },
]

export function SocialLinks() {
  return (
    <div className="social-links" aria-label="Follow K Sweet Kreations Co.">
      {socials.map(({ name, href, handle, icon }) => (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${name}: ${handle} (opens in a new tab)`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {icon}
          </svg>
          <span>{name}</span>
        </a>
      ))}
    </div>
  )
}
