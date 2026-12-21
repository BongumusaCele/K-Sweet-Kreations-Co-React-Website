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
