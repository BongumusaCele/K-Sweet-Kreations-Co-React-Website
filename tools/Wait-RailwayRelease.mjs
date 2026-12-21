import { readFile } from 'node:fs/promises'

const expected = JSON.parse(
  (await readFile(process.argv[2] || 'release/release.json', 'utf8')).replace(
    /^\uFEFF/,
    '',
  ),
)
if (
  ![expected.frontendCommit, expected.backendCommit].every((value) =>
    /^[a-f0-9]{40}$/.test(value),
  )
)
  throw new Error('Invalid committed release identifiers.')
const origin =
  process.env.RAILWAY_SITE_URL ||
  'https://bakery-web-production-7d9b59b8.up.railway.app'
if (new URL(origin).protocol !== 'https:')
  throw new Error('Release verification requires HTTPS.')
const deadline = Date.now() + 5 * 60_000
while (Date.now() < deadline) {
  try {
    const [health, response] = await Promise.all([
      fetch(`${origin}/api/health`, {
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      }),
      fetch(`${origin}/release.json?revision=${expected.frontendCommit}`, {
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      }),
    ])
    if (health.ok && response.ok) {
      const active = await response.json()
      if (
        active.frontendCommit === expected.frontendCommit &&
        active.backendCommit === expected.backendCommit
      ) {
        console.log(
          `Verified deployed main commits: frontend ${active.frontendCommit}, backend ${active.backendCommit}`,
        )
        process.exit(0)
      }
    }
  } catch {
    /* A build or cutover can temporarily make the endpoint unavailable. */
  }
  console.log(
    'Waiting for the committed release to pass health checks and become active…',
  )
  await new Promise((resolve) => setTimeout(resolve, 5000))
}
throw new Error(
  'Railway did not activate the expected committed release before the verification timeout.',
)
