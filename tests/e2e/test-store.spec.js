import { test, expect } from '@playwright/test'
import { mockPublic, publicData } from '../fixtures.js'

test('a hosted sandbox is clearly labelled before customers enter order details', async ({
  page,
}) => {
  await mockPublic(page)
  await page.route('**/api/website', (route) =>
    route.fulfill({ json: { ...publicData(), testMode: true } }),
  )
  await page.goto('/')
  await expect(page.locator('.test-store-notice')).toContainText(
    'No real payments',
  )
  await page.goto('/#builder')
  await expect(page.locator('.test-store-notice')).toContainText(
    'Emails are sent to the addresses entered.',
  )
  await expect(
    page.getByRole('heading', { name: 'Tell us about your cake' }),
  ).toBeVisible()
})
