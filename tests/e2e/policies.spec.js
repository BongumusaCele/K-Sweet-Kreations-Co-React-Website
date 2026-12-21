import { test, expect } from '@playwright/test'
import { mockPublic } from '../fixtures.js'

test.beforeEach(async ({ page }) => mockPublic(page))

test('all supplied policy sections are readable and reachable from the footer', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .locator('footer')
    .getByRole('link', { name: 'Ordering policies & terms', exact: true })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Ordering Policies & Terms and Conditions',
  )
  await expect(page.locator('.policy-section')).toHaveCount(14)
  await expect(
    page.getByText(
      'Deposits are not automatically forfeited in every cancellation.',
      { exact: false },
    ),
  ).toBeVisible()
  const contents = page.getByRole('navigation', { name: 'On this policy page' })
  await contents
    .getByRole('button', { name: 'Allergies & Food Safety', exact: true })
    .click()
  await expect(
    page.getByRole('heading', {
      name: '10. Allergies & Food Safety',
      exact: true,
    }),
  ).toBeFocused()
  await expect(page).toHaveURL(/#policies$/)
  await expect(
    page.getByText(
      'A 24-hour reporting request helps us investigate promptly',
      { exact: false },
    ),
  ).toBeAttached()
  await page
    .getByRole('link', { name: 'Read custom cake ordering information' })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Custom Cakes — Ordering Information',
  )
  await expect(page.locator('.policy-section')).toHaveCount(4)
  await expect(
    page.getByText('Custom cakes include Swiss meringue buttercream covering', {
      exact: false,
    }),
  ).toBeVisible()
  await expect(
    page.getByText(
      'Exact replicas of another baker’s work are not guaranteed.',
      { exact: false },
    ),
  ).toBeVisible()
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
})

test('custom form policy links preserve entered details in the original tab', async ({
  page,
  context,
}) => {
  await page.goto('/#builder')
  await page.getByLabel('Full name', { exact: true }).fill('Cake Buyer')
  const popupPromise = context.waitForEvent('page')
  await page
    .locator('form')
    .getByRole('link', {
      name: 'ordering policies & terms and conditions',
      exact: true,
    })
    .click()
  const popup = await popupPromise
  await expect(popup).toHaveURL(/#policies$/)
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(
    'Cake Buyer',
  )
  await expect(page).toHaveURL(/#builder$/)
  await popup.close()
})
