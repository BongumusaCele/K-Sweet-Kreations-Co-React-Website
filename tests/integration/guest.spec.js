import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { addDays, today, slots } from '../../src/rules.js'

// Guest-first ordering against the real API and a disposable database:
// order, quote, pay and track without an account, then link to an account.
const password = 'IntegrationOnly123!'
const pdf = Buffer.from('%PDF-1.4\nguest proof')
function collection(days = 9) {
  let date = addDays(today(), days)
  while (!slots(date).length) date = addDays(date, 1)
  return { date, time: '10:00' }
}
async function successful(response, status = 204) {
  expect(response.status(), await response.text()).toBe(status)
  return response
}
async function login(request, email = 'admin@integration.test') {
  await successful(
    await request.post('/api/Auth/login', { data: { email, password } }),
    200,
  )
}
async function register(request, email) {
  await successful(
    await request.post('/api/Auth/register', {
      data: {
        fullName: 'Integration Customer',
        email,
        phoneNumber: '0821234567',
        password,
        confirmPassword: password,
      },
    }),
    201,
  )
  await login(request, email)
}
async function snapshot(request) {
  return (await successful(await request.get('/api/website'), 200)).json()
}
const tracked = (code) => ({ headers: { 'X-Tracking-Code': code } })
async function track(request, code, status = 200) {
  const response = await successful(
    await request.get('/api/website/guest', tracked(code)),
    status,
  )
  return status === 200 ? response.json() : null
}

test('guests order, pay and track without an account; codes are private and retries are safe', async ({
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  const staff = await playwright.request.newContext({ baseURL })
  const guest = await playwright.request.newContext({ baseURL })
  const stranger = await playwright.request.newContext({ baseURL })
  try {
    const suffix = Date.now()
    await login(admin)
    await successful(
      await admin.post('/api/website/products', {
        data: {
          name: `Guest cake ${suffix}`,
          description: 'Guest checkout product',
          category: 'Cakes',
          price: 250,
          size: '20 cm',
          servings: '12',
          active: true,
          image: '',
        },
      }),
    )
    const product = (await snapshot(admin)).products.find(
      (p) => p.name === `Guest cake ${suffix}`,
    )
    await successful(
      await admin.post('/api/Auth/staff', {
        data: {
          fullName: 'Guest test staff',
          phoneNumber: '0821234567',
          email: `guest-staff-${suffix}@integration.test`,
          password,
          confirmPassword: password,
        },
      }),
      201,
    )
    await login(staff, `guest-staff-${suffix}@integration.test`)

    const order = {
      submissionId: randomUUID(),
      name: 'Guest Buyer',
      phone: '0821234567',
      ...collection(),
      instructions: '',
      items: [{ id: product.id, quantity: 2 }],
    }
    // Guests must leave an email; bakery accounts cannot place customer orders.
    await successful(
      await guest.post('/api/website/orders', { data: order }),
      400,
    )
    await successful(
      await staff.post('/api/website/orders', {
        data: { ...order, submissionId: randomUUID() },
      }),
      403,
    )
    const withEmail = { ...order, email: `buyer-${suffix}@integration.test` }
    const first = await (
      await successful(
        await guest.post('/api/website/orders', { data: withEmail }),
        200,
      )
    ).json()
    expect(first.reference).toMatch(/^KSK-\d{6}$/)
    expect(first.trackingCode).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)

    // A lost response returns the same order with a fresh access link; the original code stays valid.
    const retry = await (
      await successful(
        await guest.post('/api/website/orders', { data: withEmail }),
        200,
      )
    ).json()
    expect(retry.id).toBe(first.id)
    expect(retry.trackingCode).not.toBe(first.trackingCode)
    await track(stranger, first.trackingCode, 200)
    expect(retry.trackingCode).toMatch(/^link\./)
    const code = retry.trackingCode

    // Human-readable codes tolerate formatting; private email tokens remain opaque and case-sensitive.
    await track(stranger, first.trackingCode.toLowerCase().replaceAll('-', ' '))
    const view = await track(stranger, code)
    expect(view.orders).toHaveLength(1)
    expect(view.orders[0]).toMatchObject({
      id: first.id,
      guest: true,
      total: 500,
      owner: `buyer-${suffix}@integration.test`,
    })
    await track(stranger, 'AAAA-AAAA-AAAA', 404)
    await successful(await stranger.get('/api/website/guest'), 404)
    expect((await snapshot(stranger)).orders).toHaveLength(0)
    const bakeryView = (await snapshot(staff)).orders.find(
      (o) => o.id === first.id,
    )
    expect(bakeryView).toMatchObject({ guest: true, name: 'Guest Buyer' })

    // Pay without an account: proof needs the code; one pending proof at a time.
    const proof = {
      multipart: {
        reference: `GUEST-${suffix}`,
        file: { name: 'proof.pdf', mimeType: 'application/pdf', buffer: pdf },
      },
    }
    await successful(
      await stranger.post(`/api/website/guest/orders/${first.id}/proof`, {
        ...proof,
        ...tracked('AAAA-AAAA-AAAA'),
      }),
      404,
    )
    await successful(
      await guest.post(`/api/website/guest/orders/${first.id}/proof`, {
        ...proof,
        ...tracked(code),
      }),
    )
    await successful(
      await guest.post(`/api/website/guest/orders/${first.id}/proof`, {
        ...proof,
        ...tracked(code),
      }),
      409,
    )
    const paid = (await track(guest, code)).orders[0]
    expect(paid.payments[0]).toMatchObject({
      amount: 500,
      status: 'Awaiting verification',
      proofUrl: null,
    })
    await successful(
      await admin.patch(`/api/website/payments/${paid.payments[0].id}/verify`, {
        data: { status: 'Verified' },
      }),
    )
    await successful(
      await staff.post(`/api/website/orders/${first.id}/approve-slot`),
    )
    await successful(
      await staff.patch(`/api/website/orders/${first.id}/status`, {
        data: { status: 'Confirmed' },
      }),
    )
    const confirmed = (await track(guest, code)).orders[0]
    expect(confirmed).toMatchObject({ status: 'Confirmed', paid: 500 })
    await successful(
      await guest.post(`/api/website/guest/orders/${first.id}/cancel`, {
        ...tracked(code),
      }),
    )
    expect((await track(guest, code)).orders[0].cancelRequested).toBe(true)
  } finally {
    await Promise.all([admin, staff, guest, stranger].map((c) => c.dispose()))
  }
})

test('guests request and accept a quote with one code, then link it to an account', async ({
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  const guest = await playwright.request.newContext({ baseURL })
  const customer = await playwright.request.newContext({ baseURL })
  const other = await playwright.request.newContext({ baseURL })
  try {
    const suffix = Date.now()
    await login(admin)
    const created = await (
      await successful(
        await guest.post('/api/website/requests', {
          multipart: {
            submissionId: randomUUID(),
            name: 'Guest Quote',
            phone: '0821234567',
            email: `quote-${suffix}@integration.test`,
            ...collection(10),
            size: '20 cm',
            flavour: 'Vanilla',
            filling: 'Buttercream',
            comments: 'Blue flowers',
            file: {
              name: 'inspiration.jpg',
              mimeType: 'image/jpeg',
              buffer: Buffer.from([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            },
          },
        }),
        200,
      )
    ).json()
    const code = created.trackingCode
    expect(created.reference).toMatch(/^REQ-\d{6}$/)
    expect((await track(guest, code)).requests[0]).toMatchObject({
      id: created.id,
      status: 'Submitted',
      guest: true,
    })
    await successful(
      await admin.post(`/api/website/requests/${created.id}/quote`, {
        data: { amount: 800, notes: 'Two tiers with blue flowers' },
      }),
    )
    await successful(
      await guest.post(`/api/website/guest/requests/${created.id}/respond`, {
        data: { status: 'Accepted' },
        ...tracked(code),
      }),
    )
    // The accepted quote's order shares the request's tracking code.
    const accepted = await track(guest, code)
    expect(accepted.requests[0].status).toBe('Accepted')
    expect(accepted.orders).toHaveLength(1)
    expect(accepted.orders[0]).toMatchObject({
      type: 'Custom',
      total: 800,
      guest: true,
    })

    // Linking needs the code: signing up with the same email is not enough.
    await register(customer, `quote-${suffix}@integration.test`)
    expect((await snapshot(customer)).orders).toHaveLength(0)
    await successful(
      await customer.post('/api/website/claim', {
        data: { code: 'AAAA-AAAA-AAAA' },
      }),
      404,
    )
    await successful(
      await guest.post('/api/website/claim', { data: { code } }),
      401,
    )
    await successful(
      await customer.post('/api/website/claim', { data: { code } }),
    )
    await successful(
      await customer.post('/api/website/claim', { data: { code } }),
    )
    const mine = await snapshot(customer)
    expect(mine.orders.map((o) => o.id)).toEqual([accepted.orders[0].id])
    expect(mine.requests.map((r) => r.id)).toEqual([created.id])
    expect(mine.orders[0].guest).toBe(false)
    await register(other, `other-${suffix}@integration.test`)
    await successful(
      await other.post('/api/website/claim', { data: { code } }),
      409,
    )
    // The private link keeps working after linking.
    expect((await track(guest, code)).orders[0].guest).toBe(false)
  } finally {
    await Promise.all([admin, guest, customer, other].map((c) => c.dispose()))
  }
})

test('a guest places an order in the browser and pays from the tracking page', async ({
  page,
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  try {
    const suffix = Date.now()
    await login(admin)
    await successful(
      await admin.post('/api/website/products', {
        data: {
          name: `Browser guest cake ${suffix}`,
          description: 'Guest browser product',
          category: 'Cakes',
          price: 199.5,
          size: '20 cm',
          servings: '12',
          active: true,
          image: '',
        },
      }),
    )
    await page.goto('/#shop')
    await page
      .getByRole('textbox', { name: 'Search products' })
      .fill(`Browser guest cake ${suffix}`)
    await page.getByRole('button', { name: 'Add to cart' }).click()
    await page.getByRole('button', { name: 'Cart, 1 items' }).click()
    await page.getByRole('button', { name: 'Proceed to checkout' }).click()
    await page
      .getByLabel('Email address')
      .fill(`browser-${suffix}@integration.test`)
    await page.getByLabel('Full name').fill('Browser Guest')
    await page.getByLabel('Phone number').fill('0821234567')
    const slot = collection(4)
    await page.getByLabel('Preferred collection date').fill(slot.date)
    await page.getByLabel('Collection time').selectOption(slot.time)
    await page.getByRole('button', { name: /Review order/ }).click()
    await page
      .getByRole('button', {
        name: 'Confirm order and choose payment',
        exact: true,
      })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Your order is saved' }),
    ).toBeVisible()
    const code = (
      await page.locator('.tracking-code strong').textContent()
    ).trim()
    expect(page.url()).toContain(`/` + code + `/start`)
    await expect(page.getByText('Submit EFT proof')).toHaveCount(0)
    await expect(page.getByRole('alert')).toContainText(
      'temporarily unavailable',
    )
    await page.reload()
    await expect(page.locator('.tracking-code strong')).toHaveText(code)
    await page.getByRole('button', { name: 'View saved order' }).click()
    await expect(page).toHaveURL(new RegExp('#track/' + code + '$'))
    await expect(
      page.getByRole('link', { name: 'Pay now', exact: true }),
    ).toBeVisible()
  } finally {
    await admin.dispose()
  }
})
