import { test, expect } from '@playwright/test'
import { mockPublic } from '../fixtures.js'

const code = 'ABCD-EFGH-JKMN'
const path = `pay/55/${code}`
const hosted = 'https://express.stitch.money/test-checkout'
const sample = () => ({
  id: 55,
  reference: 'KSK-000055',
  guest: true,
  name: 'Guest Buyer',
  type: 'Custom',
  total: 750,
  paid: 0,
  status: 'Awaiting confirmation',
  date: '2027-01-15',
  time: '10:00',
  slotApproved: true,
  items: [],
  payments: [],
  history: [],
  stitch: null,
})

async function setup(page) {
  await mockPublic(page)
  const state = {
    order: sample(),
    creates: 0,
    checks: 0,
    paid: false,
    expired: false,
    failCreate: false,
    method: null,
  }
  await page.route('**/api/stitch/availability', (route) =>
    route.fulfill({ json: { enabled: true, testMode: true } }),
  )
  await page.route('**/api/stitch/orders/55', (route) => {
    expect(route.request().headers()['x-tracking-code']).toBe(code)
    return route.fulfill({ json: state.order })
  })
  await page.route('**/api/website/guest', (route) =>
    route.fulfill({ json: { requests: [], orders: [state.order] } }),
  )
  await page.route('**/api/stitch/orders/55/checkout', (route) => {
    state.creates++
    state.method = route.request().postDataJSON()?.method
    if (state.failCreate)
      return route.fulfill({
        status: 504,
        json: {
          detail: 'Stitch timed out. Check payment status before retrying.',
        },
      })
    state.order.stitch = {
      id: state.creates,
      state: 'Pending',
      amount: 375,
      checkoutUrl: hosted,
      testMode: true,
    }
    return route.fulfill({ json: state.order.stitch })
  })
  await page.route('**/api/stitch/orders/55/check', (route) => {
    state.checks++
    if (state.paid) {
      state.order.paid = 375
      state.order.status = 'Confirmed'
      state.order.stitch = {
        ...state.order.stitch,
        state: 'Completed',
        checkoutUrl: null,
      }
      state.order.payments = [
        { id: 1, amount: 375, reference: 'STITCH-TEST', status: 'Verified' },
      ]
    } else if (state.expired)
      state.order.stitch = {
        ...state.order.stitch,
        state: 'Expired',
        checkoutUrl: null,
      }
    return route.fulfill({ json: state.order.stitch })
  })
  await page.route('**/api/stitch/return-context**', (route) =>
    route.fulfill({
      json: {
        choices: [
          {
            orderId: 55,
            reference: 'KSK-000055',
            paymentPath: `${path}/return`,
            orderPath: `track/${code}`,
          },
        ],
      },
    }),
  )
  await page.route(hosted, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<h1>Stitch test checkout</h1><button onclick="location.href='http://127.0.0.1:5173/#payment-return'">Return to bakery</button>`,
    }),
  )
  return state
}

test('same-tab checkout returns to a verified deposit receipt without exposing codes in storage', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto(`/#${path}/start`)
  expect(state.creates).toBe(0)
  await page.getByRole('button', { name: 'Pay now', exact: true }).click()
  await expect(page).toHaveURL(hosted)
  expect(state.creates).toBe(1)
  state.paid = true
  await page.getByRole('button', { name: 'Return to bakery' }).click()
  await expect(
    page.getByRole('heading', { name: 'Payment received', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('Your booking is confirmed.', { exact: false }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Your receipt' }),
  ).toBeVisible()
  expect(state.checks).toBeGreaterThan(0)
  expect(state.creates).toBe(1)
  await expect(page.getByText('Submit EFT proof')).toHaveCount(0)
  const stored = await page.evaluate(() =>
    JSON.stringify({
      session: { ...sessionStorage },
      local: { ...localStorage },
    }),
  )
  expect(stored).not.toContain(code)
  expect(stored).not.toContain('Guest Buyer')
})

test('unpaid return preserves the order and resumes the same checkout; expired links may be replaced', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto(`/#${path}/start`)
  await page.getByRole('button', { name: 'Pay now', exact: true }).click()
  await expect(page).toHaveURL(hosted)
  await page.getByRole('button', { name: 'Return to bakery' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Payment received' }),
  ).toHaveCount(0)
  await page
    .getByRole('button', { name: 'Continue payment', exact: true })
    .click()
  await expect(page).toHaveURL(hosted)
  expect(state.creates).toBe(1)
  state.expired = true
  await page.getByRole('button', { name: 'Return to bakery' }).click()
  await expect(
    page.getByRole('button', { name: 'Pay now', exact: true }),
  ).toBeVisible()
  state.expired = false
  await page.getByRole('button', { name: 'Pay now', exact: true }).dblclick()
  await expect(page).toHaveURL(hosted)
  expect(state.creates).toBe(2)
})

test('checkout creation failure retains the order and offers recovery instead of order resubmission', async ({
  page,
}) => {
  const state = await setup(page)
  state.failCreate = true
  await page.goto(`/#${path}/start`)
  await page.getByRole('button', { name: 'Pay now', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('timed out')
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Continue to payment/ }),
  ).toHaveCount(0)
  expect(state.creates).toBe(1)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  expect(state.creates).toBe(1)
})

test('browser Back from checkout does not bounce back or create another attempt', async ({
  page,
}) => {
  const state = await setup(page)
  await page.goto(`/#track/${code}`)
  await page.getByRole('link', { name: 'Pay now', exact: true }).click()
  await page.getByRole('button', { name: 'Pay now', exact: true }).click()
  await expect(page).toHaveURL(hosted)
  await page.goBack()
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  expect(state.creates).toBe(1)
})

test('path-based provider return ignores a claimed paid status until the server verifies it', async ({
  page,
}) => {
  const state = await setup(page)
  state.order.stitch = {
    id: 1,
    state: 'Pending',
    amount: 375,
    checkoutUrl: hosted,
    testMode: true,
  }
  await page.goto(
    '/payment-return?status=paid&payment_id=untrusted&reference=untrusted',
  )
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Payment received' }),
  ).toHaveCount(0)
  expect(state.checks).toBeGreaterThan(0)
  expect(state.creates).toBe(0)
})

test('a cancelled order cannot start another payment', async ({ page }) => {
  const state = await setup(page)
  state.order.status = 'Cancelled'
  await page.goto(`/#${path}/start`)
  await expect(
    page.getByText('This order has been cancelled', { exact: false }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Pay now', exact: true }),
  ).toHaveCount(0)
  expect(state.creates).toBe(0)
})

test('payment choices show brand icons and the chosen wallet is sent only after Pay now', async ({
  page,
}) => {
  const state = await setup(page)
  await page.route('**/api/stitch/availability', (route) =>
    route.fulfill({
      json: {
        enabled: true,
        testMode: true,
        methods: ['CARD', 'APPLE_PAY', 'GOOGLE_PAY'],
      },
    }),
  )
  await page.goto(`/#${path}/start`)
  await expect(
    page.getByRole('group', { name: 'Choose how to pay' }),
  ).toBeVisible()
  expect(state.creates).toBe(0)
  await page.getByRole('radio', { name: /Google Pay/ }).check()
  await expect(page.locator('img[src$="googlepay.svg"]')).toBeVisible()
  await page.getByRole('button', { name: 'Pay now', exact: true }).click()
  await expect(page).toHaveURL(hosted)
  expect(state.method).toBe('GOOGLE_PAY')
  expect(state.creates).toBe(1)
})
