import { test, expect } from '@playwright/test'
import { mockPublic, publicData } from '../fixtures.js'

test('logo and social profiles work across desktop and mobile layouts', async ({
  page,
}) => {
  await mockPublic(page)
  await page.goto('/')
  const logo = page.locator('.site-header .bakery-logo')
  await expect(logo).toBeVisible()
  await expect
    .poll(() =>
      logo.evaluate((image) => image.complete && image.naturalWidth > 0),
    )
    .toBe(true)
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    /images\/favicon\.svg\?v=2$/,
  )
  await expect(
    page.locator('footer a', { hasText: 'Instagram' }),
  ).toHaveAttribute('href', 'https://www.instagram.com/ksweet_kreationsco/')
  await expect(page.locator('footer a', { hasText: 'TikTok' })).toHaveAttribute(
    'href',
    'https://www.tiktok.com/@ksweetkreationsco',
  )
  await expect(
    page.locator('footer a', { hasText: 'WhatsApp' }),
  ).toHaveAttribute('href', 'https://wa.me/27697169617')
  for (const width of [320, 390, 768, 900, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(logo).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#contact')
  await expect(page.locator('main .social-links a')).toHaveCount(3)
  await page.screenshot({
    path: 'test-results/branding-mobile.png',
    fullPage: true,
  })
})

test('enquiry validates required, email and meaningful message values before posting', async ({
  page,
}) => {
  await mockPublic(page)
  let calls = 0
  await page.route('**/api/website/enquiries', (route) => {
    calls++
    return route.fulfill({ status: 204 })
  })
  await page.goto('/#contact')
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click()
  await expect(page.getByLabel('Your name')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await page.getByLabel('Your name').fill('Cake Buyer')
  await page.getByLabel('Email address').fill('invalid-email')
  await page.getByLabel('Subject').fill('Birthday cake')
  await page
    .getByLabel('Your message')
    .fill('Can you help with a birthday cake?')
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click()
  await expect(page.getByLabel('Email address')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await page.getByLabel('Email address').fill('buyer@example.test')
  await page.getByLabel('Your message').fill('          ')
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Please complete all required fields.',
  )
  expect(calls).toBe(0)
  await page
    .getByLabel('Your message')
    .fill('Can you help with a birthday cake?')
  await page.getByRole('button', { name: 'Send enquiry', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Your enquiry has been sent' }),
  ).toBeVisible()
  expect(calls).toBe(1)
})

test('registration validates phone and confirmation without losing typed details', async ({
  page,
}) => {
  await mockPublic(page)
  let calls = 0
  await page.route('**/api/Auth/register', (route) => {
    calls++
    return route.fulfill({
      status: 400,
      json: { message: 'Unexpected submission' },
    })
  })
  await page.goto('/#account')
  await page
    .getByRole('button', { name: 'New here? Create an account' })
    .click()
  await page.getByLabel('Full name', { exact: true }).fill('Cake Buyer')
  await page.getByLabel('Email address').fill('buyer@example.test')
  await page.getByLabel('Phone number').fill('letters-only')
  await page.getByLabel('Password', { exact: true }).fill('Password123!')
  await page
    .getByLabel('Confirm password', { exact: true })
    .fill('Different123!')
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(page.getByLabel('Phone number')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await page.getByLabel('Phone number').fill('0821234567')
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(page.getByRole('alert')).toContainText('Passwords must match.')
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(
    'Cake Buyer',
  )
  expect(calls).toBe(0)
})

test('new products require a valid price and photograph while edits can retain a photo', async ({
  page,
}) => {
  await mockPublic(page)
  await page.route('**/api/Auth/me', (route) =>
    route.fulfill({
      json: {
        userId: 1,
        fullName: 'Bakery Admin',
        email: 'admin@example.test',
        role: 'Admin',
      },
    }),
  )
  await page.route('**/api/website', (route) =>
    route.fulfill({ json: publicData() }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Products', exact: true }).click()
  await page.getByRole('button', { name: /Add product|Add a product/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('input[type="file"]')).toHaveAttribute(
    'required',
    '',
  )
  await dialog.getByLabel('Product name').fill('Berry Cake')
  await dialog
    .getByLabel('Description', { exact: true })
    .fill('A berry celebration cake.')
  await dialog.getByLabel('Price (R)').fill('0')
  await dialog.getByLabel('Size', { exact: true }).fill('20 cm')
  await dialog.getByLabel('Servings', { exact: true }).fill('12')
  await dialog.getByRole('button', { name: 'Save product' }).click()
  await expect(dialog.getByLabel('Price (R)')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await dialog.getByLabel('Price (R)').fill('450')
  await dialog.getByRole('button', { name: 'Save product' }).click()
  await expect(dialog.locator('input[type="file"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image'),
  })
  await dialog.getByRole('button', { name: 'Save product' }).click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Choose a JPG, PNG or WebP image.',
  )
  await dialog.getByRole('button', { name: 'Close details' }).click()
  await page
    .getByRole('button', { name: 'Edit product', exact: true })
    .first()
    .click()
  await expect(dialog.locator('input[type="file"]')).not.toHaveAttribute(
    'required',
    '',
  )
})
