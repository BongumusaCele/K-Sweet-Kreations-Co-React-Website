import { test, expect } from '@playwright/test'
import { mockPublic, publicData } from '../fixtures.js'

const cake = {
  id: 7,
  title: 'Pink floral celebration',
  description: 'Buttercream flowers and pink piping.',
  size: '20 cm',
  servings: '12–16',
  flavour: 'Chocolate',
  filling: 'Berry',
  pricePaid: 750,
  published: true,
  images: ['/images/celebration.jpg', '/images/chocolate.jpg'],
}
test('previous cake details lead to an editable, referenced guest quote', async ({
  page,
}) => {
  await mockPublic(page)
  await page.route('**/api/website', (route) =>
    route.fulfill({ json: { ...publicData(), inspirations: [cake] } }),
  )
  await page.goto('/#inspiration')
  await expect(
    page.getByRole('heading', { name: 'Cake inspiration', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Previously ordered for')).toBeVisible()
  await page.getByRole('button', { name: 'View details', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('img')).toHaveCount(2)
  await expect(dialog.getByText('Berry', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Request a similar cake' }).click()
  await expect(page).toHaveURL(/#builder$/)
  await expect(
    page.getByRole('combobox', { name: 'Cake size', exact: true }),
  ).toHaveValue('20 cm')
  await expect(
    page.getByRole('combobox', { name: 'Classic flavours', exact: true }),
  ).toHaveValue('Chocolate')
  await expect(
    page.getByRole('combobox', { name: 'Filling', exact: true }),
  ).toHaveCount(0)
  await page
    .getByRole('combobox', { name: 'Classic flavours', exact: true })
    .selectOption('Vanilla & vanilla buttercream')
  await expect(
    page.getByLabel('Design, cake message and special instructions'),
  ).toHaveValue(cake.description)
  await page
    .getByRole('button', { name: 'Start without this inspiration' })
    .click()
  await expect(
    page.getByText('Inspired by Pink floral celebration'),
  ).toHaveCount(0)
})

test('inspiration mobile layout and empty state', async ({ page }) => {
  await mockPublic(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#inspiration')
  await expect(
    page.getByRole('heading', { name: 'Our next creations are on their way' }),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('Admin edits a finished cake without replacing its photographs', async ({
  page,
}) => {
  const entry = { ...cake, orderId: 42, publicationApproved: true }
  let saved = false
  await page.route('**/api/Auth/me', (route) =>
    route.fulfill({
      json: {
        userId: 1,
        fullName: 'Demo Admin',
        email: 'admin@example.test',
        role: 'Admin',
      },
    }),
  )
  await page.route('**/api/website', (route) =>
    route.fulfill({
      json: {
        ...publicData(),
        inspirations: [entry],
        orders: [
          {
            id: 42,
            reference: 'KSK-00042',
            name: 'Private Customer',
            type: 'Custom',
            status: 'Collected',
            paid: 750,
            total: 750,
            date: '2026-12-01',
            time: '10:00',
            payments: [],
            items: [],
            history: [],
          },
        ],
      },
    }),
  )
  await page.route('**/api/website/inspirations/7', (route) => {
    expect(route.request().method()).toBe('PUT')
    const body = route.request().postDataBuffer().toString()
    expect(body).toContain('name="publicationApproved"')
    expect(body).toContain('name="orderId"')
    expect(body).not.toContain('filename=')
    saved = true
    return route.fulfill({ status: 204 })
  })
  await page.goto('/#account')
  await page
    .getByRole('navigation', { name: 'Bakery navigation' })
    .getByRole('button', { name: 'Cake inspiration' })
    .click()
  await page.getByRole('button', { name: 'Edit inspiration' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Cake title')).toHaveValue(cake.title)
  await expect(
    dialog.getByLabel('I confirm permission', { exact: false }),
  ).toBeChecked()
  await dialog
    .getByLabel('Public design description')
    .fill('Reviewed public design details')
  await dialog.getByRole('button', { name: 'Save inspiration' }).click()
  await expect(dialog).toHaveCount(0)
  expect(saved).toBe(true)
})
