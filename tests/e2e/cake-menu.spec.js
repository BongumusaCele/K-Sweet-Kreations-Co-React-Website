import { test, expect } from '@playwright/test'
import { mockPublic, publicData } from '../fixtures.js'

test('Admin can edit the menu, keep edits after failure and publish choices', async ({
  page,
}) => {
  let menu = structuredClone(publicData().cakeMenu),
    fail = true,
    saves = 0
  await mockPublic(page)
  await page.route('**/api/Auth/me', (route) =>
    route.fulfill({
      json: {
        userId: 1,
        fullName: 'Admin',
        role: 'Admin',
        email: 'admin@example.test',
      },
    }),
  )
  await page.route('**/api/website', (route) =>
    route.fulfill({ json: { ...publicData(), cakeMenu: menu } }),
  )
  await page.route('**/api/website/cake-menu', (route) => {
    saves++
    if (fail)
      return route.fulfill({
        status: 503,
        json: { message: 'Please retry saving the menu.' },
      })
    menu = { ...route.request().postDataJSON(), revision: 'saved-version' }
    return route.fulfill({ json: menu })
  })
  await page.goto('/')
  await page
    .getByRole('button', { name: 'Cake form settings', exact: true })
    .click()
  await page.getByLabel('Cake size 1', { exact: true }).fill('16 cm · 3 layers')
  await page.getByLabel('Starting price 1 (R)', { exact: true }).fill('700')
  await page
    .getByLabel('Classic flavours', { exact: true })
    .fill('New vanilla\nNew chocolate')
  await page.getByRole('button', { name: 'Add cake size', exact: true }).click()
  await page
    .getByLabel('Cake size 10', { exact: true })
    .fill('Large celebration cake')
  await page
    .getByRole('button', { name: 'Save cake form settings', exact: true })
    .click()
  await expect(page.getByRole('alert')).toContainText('Please retry')
  await expect(page.getByLabel('Cake size 1', { exact: true })).toHaveValue(
    '16 cm · 3 layers',
  )
  fail = false
  await page
    .getByRole('button', { name: 'Save cake form settings', exact: true })
    .click()
  await expect.poll(() => saves).toBe(2)
  expect(menu.sizes[0].startingPrice).toBe(700)
  expect(menu.sizes[9].startingPrice).toBeNull()
  expect(menu.classicFlavours).toEqual(['New vanilla', 'New chocolate'])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('customer sees menu prices, optional flavour groups and one selection at a time', async ({
  page,
}) => {
  await mockPublic(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#builder')
  const size = page.getByRole('combobox', { name: 'Cake size', exact: true })
  await expect(size.locator('option')).toHaveCount(10)
  await size.selectOption('15 cm · 3 layers')
  await expect(
    page.getByText('8–12 servings · Also available in a heart shape.'),
  ).toBeVisible()
  const classic = page.getByRole('combobox', {
    name: 'Classic flavours',
    exact: true,
  })
  const elevated = page.getByRole('combobox', {
    name: 'Elevated flavours',
    exact: true,
  })
  await classic.selectOption('Vanilla & vanilla buttercream')
  await elevated.selectOption('Vanilla & Caramel')
  await expect(classic).toHaveValue('')
  await expect(page.locator('input[name="flavour"]')).toHaveValue(
    'Vanilla & Caramel',
  )
  await expect(page.locator('#elevated-flavour-note')).toContainText(
    'additional charge',
  )
  await expect(elevated).not.toHaveAttribute('required')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
