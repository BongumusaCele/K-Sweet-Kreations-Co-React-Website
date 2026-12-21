import { test, expect } from '@playwright/test'
import { mockPublic } from '../fixtures.js'
import { addDays, today, slots } from '../../src/rules.js'

test('custom quote requires contact, size, collection and design but flavours are optional', async ({
  page,
}) => {
  await mockPublic(page)
  let submitted = false
  await page.route('**/api/website/requests', (route) => {
    submitted = true
    return route.fulfill({ json: { id: 99, trackingCode: 'ABCD-EFGH-JKMN' } })
  })
  await page.route('**/api/website/guest', (route) =>
    route.fulfill({ json: { orders: [], requests: [] } }),
  )
  await page.goto('/#builder')
  const form = page.locator('form').filter({
    has: page.getByRole('heading', { name: 'Tell us about your cake' }),
  })
  await expect(
    page.getByText(
      'Fields marked with an asterisk (*) are required before you can request a quote.',
    ),
  ).toBeVisible()
  for (const field of await form
    .locator(
      'input[required]:not([type="file"]),select[required],textarea[required]',
    )
    .all()) {
    await expect(field).toHaveAttribute('required', '')
    await expect(
      field.locator('xpath=ancestor::label').locator('[aria-hidden="true"]'),
    ).toHaveText('*')
  }
  await page.getByRole('button', { name: 'Send cake request' }).click()
  expect(submitted).toBe(false)
  await page
    .getByLabel('Email address', { exact: true })
    .fill('guest@example.test')
  await page.getByLabel('Full name', { exact: true }).fill('Guest Buyer')
  await page.getByLabel('Phone number', { exact: true }).fill('0821234567')
  await page
    .getByRole('combobox', { name: 'Cake size', exact: true })
    .selectOption({ index: 1 })
  for (const name of ['Classic flavours', 'Elevated flavours']) {
    const field = page.getByRole('combobox', { name, exact: true })
    await expect(field).not.toHaveAttribute('required')
    await expect(field.locator('xpath=ancestor::label')).not.toContainText('*')
  }
  await expect(
    page.getByRole('combobox', { name: 'Filling', exact: true }),
  ).toHaveCount(0)
  let date = addDays(today(), 10)
  while (!slots(date).length) date = addDays(date, 1)
  await page.getByLabel('Preferred collection date', { exact: true }).fill(date)
  await page
    .getByRole('combobox', { name: 'Collection time', exact: true })
    .selectOption('10:00')
  const design = page.getByLabel(
    'Design, cake message and special instructions',
    { exact: true },
  )
  await design.fill('Purple flowers')
  const file = page.getByLabel('Inspiration image (JPG/PNG/WebP, up to 2 MB)', {
    exact: true,
  })
  await expect(file).toHaveAttribute('required', '')
  await page.getByRole('button', { name: 'Send cake request' }).click()
  expect(submitted).toBe(false)
  await file.setInputFiles({
    name: 'inspiration.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5qkAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await design.fill('')
  await page.getByRole('button', { name: 'Send cake request' }).click()
  expect(submitted).toBe(false)
  await design.fill('   ')
  await page.getByRole('button', { name: 'Send cake request' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Please complete all required fields.',
  )
  expect(submitted).toBe(false)
  await expect(design).toHaveAttribute(
    'aria-describedby',
    'cake-design-disclaimer',
  )
  await expect(page.locator('#cake-design-disclaimer')).toContainText(
    'we cannot promise an exact replica',
  )
  await design.fill('Purple buttercream flowers and a birthday message.')
  await page.getByRole('button', { name: 'Send cake request' }).click()
  await expect(page).toHaveURL(/#track\/ABCD-EFGH-JKMN$/)
  expect(submitted).toBe(true)
})
