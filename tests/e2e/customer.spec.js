import { test, expect } from '@playwright/test'
import { mockPublic } from '../fixtures.js'
import { addDays, today, slots } from '../../src/rules.js'

test.beforeEach(async ({ page }) => mockPublic(page))
function collectionDate() {
  let date = addDays(today(), 3)
  while (!slots(date).length) date = addDays(date, 1)
  return date
}
const guestOrder = {
  id: 7,
  reference: 'KSK-000007',
  owner: 'guest@example.com',
  guest: true,
  name: 'Guest Buyer',
  phone: '0821234567',
  type: 'Standard',
  total: 720,
  paid: 0,
  status: 'Awaiting confirmation',
  date: '2027-01-05',
  time: '10:00',
  slotApproved: false,
  cancelRequested: false,
  instructions: '',
  items: [
    {
      name: 'Chocolate Luxe',
      size: '20 cm',
      image: '/images/chocolate.jpg',
      quantity: 2,
      price: 360,
    },
  ],
  payments: [],
  history: [{ status: 'Awaiting confirmation', at: '2026-12-21T08:00:00Z' }],
}
test('guests check out without an account and retain their saved order when payments are unavailable', async ({
  page,
}) => {
  let order
  const tracked = []
  await page.route('**/api/website/orders', async (route) => {
    order = route.request().postDataJSON()
    await route.fulfill({
      json: {
        id: 7,
        reference: 'KSK-000007',
        trackingCode: 'ABCD-EFGH-JKMN',
      },
    })
  })
  await page.route('**/api/website/guest', async (route) => {
    tracked.push(route.request().headers()['x-tracking-code'])
    await route.fulfill({ json: { orders: [guestOrder], requests: [] } })
  })
  await page.route('**/api/stitch/orders/7', async (route) => {
    tracked.push(route.request().headers()['x-tracking-code'])
    await route.fulfill({ json: guestOrder })
  })
  await page.goto('/#shop')
  await expect(page.locator('.product-card')).toHaveCount(2)
  await page.getByRole('button', { name: 'Add to cart' }).first().click()
  await page.getByRole('button', { name: 'Cart, 1 items' }).click()
  await page.getByRole('button', { name: 'Increase Chocolate Luxe' }).click()
  await expect(page.locator('.summary-total')).toContainText(/720/)
  await page.getByRole('button', { name: 'Proceed to checkout' }).click()
  await expect(
    page.getByText('as a guest, so no account is needed'),
  ).toBeVisible()
  await page.getByLabel('Email address').fill(' Guest@Example.com ')
  await page.getByLabel('Full name').fill('Guest Buyer')
  await page.getByLabel('Phone number').fill('0821234567')
  const date = collectionDate()
  await page.getByLabel('Preferred collection date').fill(date)
  await page.getByLabel('Collection time').selectOption('10:00')
  await page.getByRole('button', { name: /Review order/ }).click()
  await expect(
    page.getByRole('region', { name: 'Review your order' }),
  ).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit details', exact: true }).click()
  await expect(page.getByLabel('Full name')).toHaveValue('Guest Buyer')
  await expect(page.getByLabel('Preferred collection date')).toHaveValue(date)
  await page.getByRole('button', { name: /Review order/ }).click()
  expect(order).toBeFalsy()
  await page
    .getByRole('button', {
      name: 'Confirm order and choose payment',
      exact: true,
    })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  expect(order).toMatchObject({
    email: 'guest@example.com',
    name: 'Guest Buyer',
    date,
    time: '10:00',
    items: [{ id: 1, quantity: 2 }],
  })
  await expect(page).toHaveURL(/#pay\/7\/ABCD-EFGH-JKMN\/start$/)
  await page.getByRole('button', { name: 'View saved order' }).click()
  await expect(page.locator('.tracking-code')).toContainText('ABCD-EFGH-JKMN')
  await expect(
    page.getByRole('heading', { name: 'KSK-000007', exact: true }),
  ).toBeVisible()
  // Development StrictMode may run the lookup twice; it must always send this code in a header.
  expect(tracked.length).toBeGreaterThan(0)
  expect(new Set(tracked)).toEqual(new Set(['ABCD-EFGH-JKMN']))
  // The private link survives a reload; only the thank-you message is gone.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'KSK-000007', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Thank you!')).toHaveCount(0)
})
test('guests track and pay with their code, then add the order to an account', async ({
  page,
}) => {
  let claimed
  await page.route('**/api/website/guest/lookup', (route) =>
    route.request().postDataJSON().code === 'abcd efgh jkmn' &&
    route.request().postDataJSON().reference === 'KSK-000007'
      ? route.fulfill({ json: { orders: [guestOrder], requests: [] } })
      : route.fulfill({
          status: 404,
          json: { detail: 'No order matches this tracking code.' },
        }),
  )
  await page.goto('/#tracking')
  await page
    .getByLabel('Order or request reference', { exact: true })
    .first()
    .fill('KSK-000007')
  await page.getByLabel('Guest access code').fill('ZZZZ-ZZZZ-ZZZZ')
  await page.getByRole('button', { name: 'Track order' }).click()
  await expect(page.getByRole('alert')).toContainText('No order matches')
  await page.getByLabel('Guest access code').fill('abcd efgh jkmn')
  await page.getByRole('button', { name: 'Track order' }).click()
  await expect(
    page.getByRole('heading', { name: 'KSK-000007', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Pay now', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Submit EFT proof')).toHaveCount(0)

  await page.route('**/api/Auth/login', (route) =>
    route.fulfill({
      json: {
        userId: 5,
        fullName: 'Guest Buyer',
        email: 'guest@example.com',
        phoneNumber: '0821234567',
        role: 'Customer',
      },
    }),
  )
  await page.route('**/api/website/claim', async (route) => {
    claimed = route.request().postDataJSON()
    await route.fulfill({ status: 204 })
  })
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Email address').fill('guest@example.com')
  await page.getByLabel('Password', { exact: true }).fill('Password123!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(
    'Your guest order has been added to your account.',
  )
  expect(claimed).toEqual({ code: 'abcd efgh jkmn' })
})
test('catalogue filters and empty state', async ({ page }) => {
  await page.goto('/#shop')
  await page.getByRole('button', { name: 'Cupcakes', exact: true }).click()
  await expect(page.locator('.product-card')).toHaveCount(1)
  await page
    .getByRole('textbox', { name: 'Search products' })
    .fill('nothing matches')
  await expect(
    page.getByRole('heading', { name: 'No treats found' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.locator('.product-card')).toHaveCount(2)
})
test('failed login shows server message without opening an account', async ({
  page,
}) => {
  await page.route('**/api/Auth/login', (route) =>
    route.fulfill({
      status: 401,
      json: { message: 'Invalid email or password.' },
    }),
  )
  await page.goto('/#account')
  await page.getByLabel('Email address').fill('test@example.com')
  await page.getByLabel('Password', { exact: true }).fill('WrongPassword')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Invalid email or password.',
  )
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible()
})
test('unavailable API offers retry and never falls back to local sample orders', async ({
  page,
}) => {
  await page.route('**/api/website', (route) => route.abort())
  await page.goto('/#shop')
  await expect(page.getByRole('alert')).toContainText('Unable to reach')
  await expect(page.locator('.product-card')).toHaveCount(0)
  await page.unroute('**/api/website')
  await mockPublic(page)
  await page.getByRole('button', { name: 'Refresh records' }).click()
  await expect(page.locator('.product-card')).toHaveCount(2)
})
