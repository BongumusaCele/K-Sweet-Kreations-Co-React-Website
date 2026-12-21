import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { addDays, today, slots } from '../../src/rules.js'

test('Admin menu persists, rejects stale edits and customers can omit flavour and filling', async ({
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  const guest = await playwright.request.newContext({ baseURL })
  const customer = await playwright.request.newContext({ baseURL })
  let original
  async function snapshot(context = guest) {
    const response = await context.get('/api/website')
    expect(response.status(), await response.text()).toBe(200)
    return response.json()
  }
  try {
    expect(
      (
        await admin.post('/api/Auth/login', {
          data: {
            email: 'admin@integration.test',
            password: 'IntegrationOnly123!',
          },
        })
      ).status(),
    ).toBe(200)
    original = structuredClone((await snapshot()).cakeMenu)
    expect(original.sizes).toHaveLength(9)
    expect(
      (await guest.put('/api/website/cake-menu', { data: original })).status(),
    ).toBe(401)
    const email = `menu-${randomUUID()}@integration.test`
    await customer.post('/api/Auth/register', {
      data: {
        fullName: 'Menu Customer',
        phoneNumber: '0821234567',
        email,
        password: 'IntegrationOnly123!',
        confirmPassword: 'IntegrationOnly123!',
      },
    })
    await customer.post('/api/Auth/login', {
      data: { email, password: 'IntegrationOnly123!' },
    })
    expect(
      (
        await customer.put('/api/website/cake-menu', { data: original })
      ).status(),
    ).toBe(403)
    const changed = structuredClone(original)
    changed.sizes[0].name = '16 cm · 3 layers'
    changed.elevatedFlavours.push('Test elevated flavour')
    let response = await admin.put('/api/website/cake-menu', { data: changed })
    expect(response.status(), await response.text()).toBe(200)
    const saved = await response.json()
    expect(saved.revision).not.toBe(original.revision)
    expect((await snapshot()).cakeMenu.sizes[0].name).toBe('16 cm · 3 layers')
    expect(
      (await admin.put('/api/website/cake-menu', { data: original })).status(),
    ).toBe(409)
    const invalid = { ...saved, elevatedFlavours: [saved.classicFlavours[0]] }
    expect(
      (await admin.put('/api/website/cake-menu', { data: invalid })).status(),
    ).toBe(400)
    let date = addDays(today(), 10)
    while (!slots(date).length) date = addDays(date, 1)
    response = await guest.post('/api/website/requests', {
      multipart: {
        submissionId: randomUUID(),
        name: 'Menu Guest',
        phone: '0821234567',
        email: 'menu-guest@integration.test',
        date,
        time: '10:00',
        size: saved.sizes[0].name,
        comments: 'Purple buttercream flowers for a birthday.',
        file: {
          name: 'inspiration.png',
          mimeType: 'image/png',
          buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5qkAAAAASUVORK5CYII=',
            'base64',
          ),
        },
      },
    })
    expect(response.status(), await response.text()).toBe(200)
    const request = await response.json()
    const tracked = await guest.get('/api/website/guest', {
      headers: { 'X-Tracking-Code': request.trackingCode },
    })
    const details = (await tracked.json()).requests[0]
    expect(details.flavour).toBe('To be discussed')
    expect(details.filling).toBeNull()
    await admin.put('/api/website/cake-menu', {
      data: { ...saved, sizes: original.sizes },
    })
    const retained = await guest.get('/api/website/guest', {
      headers: { 'X-Tracking-Code': request.trackingCode },
    })
    expect((await retained.json()).requests[0].size).toBe('16 cm · 3 layers')
  } finally {
    if (original) {
      const current = (await snapshot(admin)).cakeMenu
      await admin.put('/api/website/cake-menu', {
        data: { ...original, revision: current.revision },
      })
    }
    await admin.dispose()
    await guest.dispose()
    await customer.dispose()
  }
})
