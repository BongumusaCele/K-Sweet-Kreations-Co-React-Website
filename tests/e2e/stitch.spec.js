import { test, expect } from '@playwright/test'
import { mockPublic } from '../fixtures.js'

test('unavailable payments keep a saved order accessible without an EFT fallback', async ({
  page,
}) => {
  await mockPublic(page)
  await page.route('**/api/stitch/orders/55', (route) =>
    route.fulfill({
      json: {
        id: 55,
        reference: 'KSK-000055',
        type: 'Standard',
        total: 450,
        paid: 0,
        status: 'Awaiting confirmation',
        date: '2027-01-15',
        time: '10:00',
        items: [],
        payments: [],
        history: [],
      },
    }),
  )
  await page.goto('/#pay/55/ABCD-EFGH-JKMN/start')
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable')
  await expect(page.getByText('Submit EFT proof')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'View saved order' }),
  ).toBeVisible()
})

test('a gateway availability failure does not hide the saved order', async ({
  page,
}) => {
  await mockPublic(page)
  await page.route('**/api/stitch/availability', (route) =>
    route.fulfill({ status: 503, json: { detail: 'Unavailable' } }),
  )
  await page.route('**/api/stitch/orders/55', (route) =>
    route.fulfill({
      json: {
        id: 55,
        reference: 'KSK-000055',
        type: 'Standard',
        total: 450,
        paid: 0,
        status: 'Awaiting confirmation',
        date: '2027-01-15',
        time: '10:00',
        items: [],
        payments: [],
        history: [],
      },
    }),
  )
  await page.goto('/#pay/55/ABCD-EFGH-JKMN/start')
  await expect(
    page.getByRole('heading', { name: 'Your order is saved' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'View saved order' }),
  ).toBeVisible()
})
