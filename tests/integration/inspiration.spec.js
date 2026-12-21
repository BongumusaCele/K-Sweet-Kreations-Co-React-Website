import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { addDays, today, slots } from '../../src/rules.js'

test('only Admin publishes paid collected custom cakes; guests see public details and can request a variation', async ({
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  const customer = await playwright.request.newContext({ baseURL })
  const guest = await playwright.request.newContext({ baseURL })
  const password = 'IntegrationOnly123!'
  const png = {
    name: 'finished.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5qkAAAAASUVORK5CYII=',
      'base64',
    ),
  }
  async function ok(response, status = 204) {
    expect(response.status(), await response.text()).toBe(status)
    return response
  }
  async function snapshot(context) {
    return (await ok(await context.get('/api/website'), 200)).json()
  }
  try {
    await ok(
      await admin.post('/api/Auth/login', {
        data: { email: 'admin@integration.test', password },
      }),
      200,
    )
    const email = `inspiration-${Date.now()}@integration.test`
    await ok(
      await customer.post('/api/Auth/register', {
        data: {
          fullName: 'Private Customer',
          phoneNumber: '0821234567',
          email,
          password,
          confirmPassword: password,
        },
      }),
      201,
    )
    await ok(
      await customer.post('/api/Auth/login', { data: { email, password } }),
      200,
    )
    let date = addDays(today(), 14)
    while (!slots(date).length) date = addDays(date, 1)
    const form = {
      submissionId: randomUUID(),
      name: 'Private Customer',
      phone: '0821234567',
      date,
      time: '10:00',
      size: '20 cm',
      flavour: 'Chocolate',
      filling: 'Berry',
      comments: 'PRIVATE original order notes',
    }
    for (const comments of ['', '   ']) {
      await ok(
        await customer.post('/api/website/requests', {
          multipart: { ...form, comments },
        }),
        400,
      )
    }
    await ok(
      await customer.post('/api/website/requests', { multipart: form }),
      400,
    )
    const created = await (
      await ok(
        await customer.post('/api/website/requests', {
          multipart: { ...form, file: png },
        }),
        200,
      )
    ).json()
    await ok(
      await admin.post(`/api/website/requests/${created.id}/quote`, {
        data: { amount: 750, notes: 'Sample quote' },
      }),
    )
    await ok(
      await customer.post(`/api/website/requests/${created.id}/respond`, {
        data: { status: 'Accepted' },
      }),
    )
    let order = (await snapshot(customer)).orders[0]
    const entry = {
      orderId: order.id,
      title: `Floral cake ${Date.now()}`,
      description: 'Public floral design',
      size: '20 cm',
      servings: '12',
      flavour: 'Chocolate',
      filling: 'Berry',
      published: 'true',
      publicationApproved: 'true',
      pricePaid: '1',
      files: png,
    }
    await ok(
      await admin.post('/api/website/inspirations', { multipart: entry }),
      400,
    )
    await ok(
      await customer.post('/api/website/inspirations', { multipart: entry }),
      403,
    )
    await ok(
      await guest.post('/api/website/inspirations', { multipart: entry }),
      401,
    )
    for (let i = 0; i < 2; i++) {
      await ok(
        await customer.post(`/api/website/orders/${order.id}/proof`, {
          multipart: { reference: `INSP-${randomUUID()}`, file: png },
        }),
      )
      order = (await snapshot(customer)).orders[0]
      const payment = order.payments.find(
        (p) => p.status === 'Awaiting verification',
      )
      await ok(
        await admin.patch(`/api/website/payments/${payment.id}/verify`, {
          data: { status: 'Verified' },
        }),
      )
    }
    for (const status of [
      'Confirmed',
      'In progress',
      'Ready for collection',
      'Collected',
    ])
      await ok(
        await admin.patch(`/api/website/orders/${order.id}/status`, {
          data: { status },
        }),
      )
    await ok(
      await admin.post('/api/website/inspirations', {
        multipart: { ...entry, publicationApproved: 'false' },
      }),
      400,
    )
    await ok(
      await admin.post('/api/website/inspirations', {
        multipart: {
          ...entry,
          files: { ...png, buffer: Buffer.from('invalid') },
        },
      }),
      400,
    )
    await ok(
      await admin.post('/api/website/inspirations', {
        multipart: { ...entry, published: 'false' },
      }),
    )
    expect(
      (await snapshot(guest)).inspirations.some((c) => c.title === entry.title),
    ).toBe(false)
    let cake = (await snapshot(admin)).inspirations.find(
      (c) => c.title === entry.title,
    )
    const { files: _files, ...details } = entry
    await ok(
      await admin.put(`/api/website/inspirations/${cake.id}`, {
        multipart: details,
      }),
    )
    cake = (await snapshot(guest)).inspirations.find((c) => c.id === cake.id)
    expect(cake.pricePaid).toBe(750)
    expect(cake.orderId).toBeNull()
    expect(JSON.stringify(cake)).not.toMatch(
      /Private Customer|PRIVATE|0821234567|@integration/,
    )
    await ok(await guest.get(cake.images[0]), 200)
    const variation = await (
      await ok(
        await guest.post('/api/website/requests', {
          multipart: {
            ...form,
            submissionId: randomUUID(),
            name: 'New Guest',
            email: 'new@example.test',
            flavour: 'Vanilla',
            comments: 'Change to purple',
            inspirationId: cake.id,
          },
        }),
        200,
      )
    ).json()
    const saved = (await snapshot(admin)).requests.find(
      (r) => r.id === variation.id,
    )
    expect(saved.flavour).toBe('Vanilla')
    expect(saved.comments).toContain(`Inspired by cake #${cake.id}`)
    await ok(
      await admin.put(`/api/website/inspirations/${cake.id}`, {
        multipart: { ...details, published: 'false' },
      }),
    )
    expect(
      (await snapshot(guest)).inspirations.some((c) => c.id === cake.id),
    ).toBe(false)
    await ok(
      await guest.post('/api/website/requests', {
        multipart: {
          ...form,
          submissionId: randomUUID(),
          email: 'new@example.test',
          inspirationId: cake.id,
        },
      }),
      400,
    )
  } finally {
    await admin.dispose()
    await customer.dispose()
    await guest.dispose()
  }
})
